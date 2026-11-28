//! GenerationalSlab — alloy C4.3 + A7.1 (cluster 8 "generational safety").
//!
//! Arena de slots con **handle generacional**: cada slot lleva un
//! `generation` counter que se incrementa cada vez que el slot se recicla.
//! Un `GenerationalHandle` viejo (idx, gen) NUNCA accede al slot reutilizado
//! — `get`/`get_mut`/`remove` con generation stale devuelven `None`.
//!
//! Es la versión más pulida del patrón generacional (confirmado por dos
//! familias de mining: A7.1 arena genérica + C4.3 slab free-list, "así lo
//! hace el crate `slab`"). Fit ByeBut: IDs de agentes/tasks/perf records
//! que hoy son `String`/`usize` y pueden quedar stale silenciosamente tras
//! restart de un slot — con `GenerationalHandle` la staleness es detectable
//! por construcción.
//!
//! ## Política de slots agotados
//!
//! Crecimiento **sin cap** (se pushea un slot nuevo al `Vec`). El free-list
//! LIFO absorbe el churn típico insert/remove; el crecimiento sólo ocurre
//! en el high-water mark histórico, nunca decrece salvo `clear()`
//! (que preserva la capacidad de slots — ver doc de `clear`).
//! Documentado: si un caller necesita un límite duro, lo impone afuera
//! (`len()` antes de `insert`).
//!
//! ## Concurrencia
//!
//! `GenerationalSlab<T>` es `Send + Sync` cuando `T: Send + Sync` (estado
//! plano, sin locks). Las mutaciones requieren `&mut self`; lecturas `&self`.
//! Para ownership compartido entre tasks, envolver en `std::sync::Mutex`
//! (o `tokio::sync::Mutex` si se necesita async) — patrón estándar del crate
//! `slab`. No hay referencias que escapar de guards porque la API es
//! borrow-based (`Option<&T>`), igual que `slab`/`generational-arena`.

/// Handle opaco a un slot del slab. Copy + Eq + Hash: se puede guardar en
/// maps/sets y comparar. La generation viaja DENTRO del handle — un slot
/// reciclado invalida automáticamente todos los handles anteriores.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash)]
pub struct GenerationalHandle {
    index: usize,
    generation: u64,
}

impl GenerationalHandle {
    /// Índice de slot (diagnóstico; no usar para acceder directo).
    pub fn index(&self) -> usize {
        self.index
    }

    /// Generation del slot al momento del insert (diagnóstico).
    pub fn generation(&self) -> u64 {
        self.generation
    }
}

enum Slot<T> {
    /// Slot vivo. `generation` es la generation vigente: un insert posterior
    /// en este slot (tras remove) usará `generation + 1`.
    Occupied { value: T, generation: u64 },
    /// Slot libre en el free-list. Conserva la última generation usada para
    /// que el próximo insert incremente desde ahí.
    Vacant { generation: u64 },
}

/// Arena de slots con handles generacionales. Ver doc del módulo.
pub struct GenerationalSlab<T> {
    slots: Vec<Slot<T>>,
    /// Índices de slots `Vacant`, LIFO (pop = reuse más reciente).
    free: Vec<usize>,
    /// Cantidad de slots ocupados (len lógico; `slots.len()` incluye vacíos).
    len: usize,
}

impl<T> Default for GenerationalSlab<T> {
    fn default() -> Self {
        Self::new()
    }
}

impl<T> GenerationalSlab<T> {
    pub fn new() -> Self {
        Self {
            slots: Vec::new(),
            free: Vec::new(),
            len: 0,
        }
    }

    pub fn with_capacity(capacity: usize) -> Self {
        Self {
            slots: Vec::with_capacity(capacity),
            free: Vec::new(),
            len: 0,
        }
    }

    /// Inserta `value` y devuelve su handle generacional.
    ///
    /// Reusa un slot libre del free-list (LIFO) si existe — su generation
    /// se incrementa, invalidando handles viejos. Si no hay slots libres,
    /// crece el vec con un slot nuevo en generation 0.
    pub fn insert(&mut self, value: T) -> GenerationalHandle {
        if let Some(index) = self.free.pop() {
            let generation = match self.slots[index] {
                Slot::Vacant { generation } => generation + 1,
                Slot::Occupied { .. } => unreachable!("free-list sólo contiene Vacant"),
            };
            self.slots[index] = Slot::Occupied { value, generation };
            self.len += 1;
            GenerationalHandle { index, generation }
        } else {
            let index = self.slots.len();
            self.slots.push(Slot::Occupied {
                value,
                generation: 0,
            });
            self.len += 1;
            GenerationalHandle { index, generation: 0 }
        }
    }

    /// Lookup inmutable. Devuelve `None` si el handle es stale (slot
    /// reutilizado con otra generation) o si el slot está vacant.
    pub fn get(&self, handle: GenerationalHandle) -> Option<&T> {
        match self.slots.get(handle.index)? {
            Slot::Occupied { value, generation } if *generation == handle.generation => {
                Some(value)
            }
            _ => None,
        }
    }

    /// Lookup mutable. Misma regla de generation que `get`.
    pub fn get_mut(&mut self, handle: GenerationalHandle) -> Option<&mut T> {
        match self.slots.get_mut(handle.index)? {
            Slot::Occupied { value, generation } if *generation == handle.generation => {
                Some(value)
            }
            _ => None,
        }
    }

    /// Remueve el valor si el handle es válido. Devuelve `None` con handle
    /// stale — el caller no puede distinguir "nunca existió" de "ya reciclado"
    /// (correcto: ambos son inválidos). El slot queda Vacant en el free-list.
    pub fn remove(&mut self, handle: GenerationalHandle) -> Option<T> {
        let index = handle.index;
        let valid = matches!(
            self.slots.get(index),
            Some(Slot::Occupied { generation, .. }) if *generation == handle.generation
        );
        if !valid {
            return None;
        }
        // Swap con Vacant preservando la generation real del slot.
        let slot = std::mem::replace(
            &mut self.slots[index],
            Slot::Vacant {
                generation: handle.generation,
            },
        );
        self.free.push(index);
        self.len -= 1;
        match slot {
            Slot::Occupied { value, .. } => Some(value),
            Slot::Vacant { .. } => unreachable!("validado Occupied arriba"),
        }
    }

    /// Itera `(handle, &T)` de los slots ocupados — los handles son los
    /// mismos que devolvió `insert`, válidos para `get`/`remove`.
    pub fn iter(&self) -> impl Iterator<Item = (GenerationalHandle, &T)> {
        self.slots.iter().enumerate().filter_map(|(index, slot)| match slot {
            Slot::Occupied { value, generation } => Some((
                GenerationalHandle {
                    index,
                    generation: *generation,
                },
                value,
            )),
            Slot::Vacant { .. } => None,
        })
    }

    /// Vacía el slab: libera valores y deja TODOS los slots Vacant.
    ///
    /// Las generations se preservan (cada slot conserva la suya y el
    /// próximo insert incrementa), así que ningún handle pre-`clear()`
    /// puede volver a ser válido — ni siquiera uno `(index=0, gen=0)`.
    /// Tradeoff: `capacity_slots()` no decrece (el high-water mark de
    /// memoria queda reservado). Si se necesita liberar esa memoria, el
    /// caller debe descartar el slab entero y crear uno nuevo — un slab
    /// nuevo reinicia generations, pero como es una instancia distinta no
    /// hay aliasing posible entre handles de slabs diferentes en la práctica
    /// (el caller no mezcla handles entre instancias).
    pub fn clear(&mut self) {
        self.free.clear();
        for (index, slot) in self.slots.iter_mut().enumerate() {
            if let Slot::Occupied { generation, .. } = slot {
                *slot = Slot::Vacant {
                    generation: *generation,
                };
                self.free.push(index);
            }
        }
        self.len = 0;
    }

    /// Cantidad de valores vivos.
    pub fn len(&self) -> usize {
        self.len
    }

    pub fn is_empty(&self) -> bool {
        self.len == 0
    }

    /// Slots totales (ocupados + vacíos en free-list). High-water mark.
    pub fn capacity_slots(&self) -> usize {
        self.slots.len()
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn insert_get_remove_roundtrip() {
        let mut slab = GenerationalSlab::new();
        let h = slab.insert("agent-1");
        assert_eq!(slab.get(h), Some(&"agent-1"));
        assert_eq!(slab.len(), 1);
        assert_eq!(slab.remove(h), Some("agent-1"));
        assert_eq!(slab.get(h), None);
        assert!(slab.is_empty());
        assert_eq!(slab.remove(h), None, "doble remove debe fallar");
    }

    #[test]
    fn stale_handle_rejected_after_slot_reuse() {
        let mut slab = GenerationalSlab::new();
        let h1 = slab.insert(100u32);
        assert_eq!(slab.remove(h1), Some(100));

        // Reuse del mismo slot → generation incrementada.
        let h2 = slab.insert(200u32);
        assert_eq!(h1.index(), h2.index(), "free-list LIFO reusa el slot");
        assert_ne!(h1.generation(), h2.generation());

        // El handle viejo NO puede leer el slot nuevo.
        assert_eq!(slab.get(h1), None);
        assert_eq!(slab.get_mut(h1), None);
        assert_eq!(slab.remove(h1), None);
        assert_eq!(slab.get(h2), Some(&200));
        assert_eq!(slab.remove(h2), Some(200));
    }

    #[test]
    fn get_mut_allows_in_place_update() {
        let mut slab = GenerationalSlab::new();
        let h = slab.insert(String::from("task"));
        slab.get_mut(h).unwrap().push_str("-done");
        assert_eq!(slab.get(h).map(String::as_str), Some("task-done"));
    }

    #[test]
    fn distinct_handles_independent() {
        let mut slab = GenerationalSlab::new();
        let a = slab.insert(1u32);
        let b = slab.insert(2u32);
        let c = slab.insert(3u32);
        assert_eq!(slab.remove(b), Some(2));
        // b stale; a y c intactos.
        assert_eq!(slab.get(b), None);
        assert_eq!(slab.get(a), Some(&1));
        assert_eq!(slab.get(c), Some(&3));
        assert_eq!(slab.len(), 2);
    }

    #[test]
    fn iter_yields_only_valid_handles() {
        let mut slab = GenerationalSlab::new();
        let h1 = slab.insert("x");
        let h2 = slab.insert("y");
        slab.insert("z");
        slab.remove(h1);

        let pairs: Vec<(GenerationalHandle, &&str)> = slab.iter().collect();
        assert_eq!(pairs.len(), 2);
        for (h, v) in pairs {
            assert_eq!(slab.get(h), Some(v));
        }
        assert!(slab.iter().all(|(h, _)| h != h1));
        assert!(slab.iter().any(|(h, _)| h == h2));
    }

    #[test]
    fn thousand_insert_remove_cycles_generations_monotonic() {
        // 1000 ciclos remove+insert sobre el MISMO slot (free-list LIFO):
        // la generation crece monótonamente y todo handle viejo es rechazado.
        let mut slab = GenerationalSlab::new();
        let mut last = slab.insert(0u32);
        for i in 1..=1000u64 {
            assert_eq!(slab.remove(last), Some((i - 1) as u32));
            let h = slab.insert(i as u32);
            assert_eq!(h.index(), last.index(), "free-list reusa el mismo slot");
            assert_eq!(
                h.generation(),
                last.generation() + 1,
                "generation debe incrementar en cada reuse"
            );
            // Handles con generations viejas rechazados.
            assert_eq!(slab.get(last), None);
            assert_eq!(slab.get_mut(last), None);
            assert_eq!(slab.remove(last), None);
            assert_eq!(slab.get(h), Some(&(i as u32)));
            last = h;
        }
        // Sólo 1 slot físico pese a 1001 inserts históricos.
        assert_eq!(slab.capacity_slots(), 1);
        assert_eq!(slab.len(), 1);
    }

    #[test]
    fn clear_invalidates_all_handles_including_gen_zero() {
        let mut slab = GenerationalSlab::new();
        let h0 = slab.insert(42u32); // (index=0, gen=0)
        let h1 = slab.insert(43u32);
        slab.remove(h1);
        slab.clear();

        // Handles viejos inválidos aunque el slot vuelva a ocupar index 0.
        assert_eq!(slab.get(h0), None);
        assert_eq!(slab.remove(h0), None);

        let h_new = slab.insert(7u32);
        assert_eq!(slab.get(h0), None, "handle (0,0) viejo no debe colisionar");
        assert_ne!(h_new, h0);
        assert_eq!(slab.get(h_new), Some(&7));
        assert_eq!(slab.len(), 1);
    }

    #[test]
    fn shared_access_via_mutex_is_send_sync() {
        // Demuestra el patrón de uso real: slab dentro de Mutex compartido.
        use std::sync::Mutex;
        let slab = std::sync::Arc::new(Mutex::new(GenerationalSlab::new()));
        let mut guard = slab.lock().unwrap();
        let h = guard.insert("agent-task-1");
        assert_eq!(guard.get(h), Some(&"agent-task-1"));
        drop(guard);
        // El tipo compuesto es Send + Sync si T lo es.
        fn assert_send_sync<T: Send + Sync>(_: &T) {}
        assert_send_sync(&slab);
    }
}
