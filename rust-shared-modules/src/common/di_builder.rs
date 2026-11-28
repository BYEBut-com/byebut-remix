//! di_builder — alloy I4.2 (phantom-type DI builder / type-state wiring).
//!
//! Primitiva reusable de inyección de dependencias con enforcement en
//! **compile-time** del wiring completo: el bug que previene es construir
//! un orchestrator/service sin una dependencia requerida (hoy posible con
//! struct literal o `Default`, p.ej. `SubagentOrchestrator` en
//! `rust-autonomous-sidecar/src/subagents/mod.rs`).
//!
//! # Modelo
//!
//! Cada dependencia del builder es un "slot" cuyo tipo es un type-state:
//!
//! - [`Missing`] — slot vacío. Es el tipo por defecto de cada parámetro.
//! - [`Present<T>`] — slot cableado, envuelve el valor `T`.
//!
//! El builder es una struct genérica con **un type parameter por
//! dependencia** (los nombres de los type params son los nombres de los
//! campos). Cada método `with_x` está implementado únicamente para la
//! instanciación donde SU slot es `Missing` y retorna la instanciación con
//! ese slot cambiado a `Present<T>` — o sea, cada `.with_x()` produce un
//! **tipo distinto** y no se puede llamar dos veces sobre el mismo slot.
//!
//! [`DiPresent`] es un trait **sellado** implementado únicamente por
//! `Present<T>`. `.build()` vive en el `impl` bounded por
//! `DiPresent` en TODOS los slots ⇒ sólo compila cuando todas las
//! dependencias requeridas están presentes.
//!
//! # Uso
//!
//! ```ignore
//! use rust_shared_modules::common::di_builder::*;
//!
//! define_di_builder! {
//!     /// Builder para `SubagentOrchestrator` (diseño — NO migrado aún).
//!     pub struct SubagentOrchestratorBuilder {
//!         /// AgentRegistry.
//!         with_registry => registry: AgentRegistry,
//!         /// Carbon engine (siempre requerido).
//!         with_carbon_engine => carbon_engine: Arc<CarbonEngine>,
//!         /// PredictionBridge — `Option` porque es opcional en runtime;
//!         /// el slot sigue siendo requerido a nivel tipo.
//!         with_prediction_bridge => prediction_bridge: Option<Arc<PredictionBridge>>,
//!     }
//!
//!     /// Ensambla el orchestrator una vez cableado todo: recibe cada dep
//!     /// desenvuelta (en el orden declarado) y devuelve el producto.
//!     build(registry, carbon_engine, prediction_bridge) -> SubagentOrchestrator {
//!         SubagentOrchestrator::from_di_parts(
//!             registry,
//!             carbon_engine,
//!             prediction_bridge,
//!         )
//!     }
//! }
//!
//! // ✅ Compila: orden libre, build() disponible al final.
//! let orch = SubagentOrchestratorBuilder::new()
//!     .with_carbon_engine(engine)
//!     .with_registry(registry)
//!     .with_prediction_bridge(Some(bridge))
//!     .build();
//!
//! // ❌ NO compila (verificado manualmente — los compile-fail no caben en
//! // unit tests): `.build()` no existe hasta cablear los 3 slots, y
//! // `.with_registry()` no existe una vez que `registry` es `Present`.
//! ```
//!
//! Convenciones del macro:
//! - Cada dependencia se declara `with_<nombre> => <campo>: <Tipo>`.
//!   `with_<nombre>` es el método público; `<campo>` es el nombre del campo
//!   interno (usado en `self.<campo>.into_inner()` dentro de `build`).
//! - Dependencias opcionales en runtime se declaran con su tipo `Option<T>`:
//!   el SLOT es requerido a nivel tipo (hay que llamar `.with_x(Some/None)`),
//!   pero el valor puede ser `None`. Si un dep es genuinamente opcional y no
//!   querés forzar el `.with_x`, ese caso queda fuera del scope de esta
//!   primitiva (el builder garantiza deps REQUERIDAS).
//! - `build(a, b, ...) -> Tipo { ... }` es `self`-consuming: el macro
//!   desenvuelve cada slot con `.into_inner()` y los liga a los nombres
//!   declarados entre paréntesis (en el orden de declaración de deps), así
//!   el cuerpo recibe las dependencias ya desempaquetadas. NO se puede
//!   usar `self` dentro del cuerpo (higiene de macros: el `self` del
//!   usuario no resuelve contra el `self` generado por el macro).

/// Estado de slot VACÍO: la dependencia todavía no fue proveída.
///
/// Es el default de cada type parameter del builder generado por
/// [`define_di_builder`]. No implementa [`DiPresent`], por lo que un builder
/// con cualquier slot en `Missing` no expone `.build()`.
#[derive(Debug, Clone, Copy, Default, PartialEq, Eq, Hash)]
pub struct Missing;

/// Estado de slot CABLEADO: envuelve el valor de la dependencia.
///
/// Único tipo que implementa [`DiPresent`] (vía blanket impl sellada), así
/// que `Present<T>` en TODOS los slots es la condición exacta para que
/// `.build()` exista.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash)]
pub struct Present<T>(pub T);

impl<T> Present<T> {
    /// Consume el wrapper y devuelve la dependencia.
    #[inline]
    pub fn into_inner(self) -> T {
        self.0
    }

    /// Referencia a la dependencia sin consumir el wrapper.
    #[inline]
    pub fn get(&self) -> &T {
        &self.0
    }
}

mod private {
    /// Sello del trait [`super::DiPresent`]: impide que crates externos
    /// implementen `DiPresent` para sus propios tipos y bypass-ear el
    /// invariante de `.build()`.
    pub trait Sealed {}
}

impl<T> private::Sealed for Present<T> {}

/// Prueba en compile-time de que un slot está cableado.
///
/// Sólo `Present<T>` la implementa (blanket impl sobre el sello privado),
/// con `Value = T`. El `impl` de `.build()` del builder exige `DiPresent`
/// en cada slot ⇒ `build()` no compila hasta que todas las dependencias
/// requeridas están.
pub trait DiPresent: private::Sealed {
    /// Tipo de la dependencia desenvuelta.
    type Value;

    /// Consume el slot y devuelve la dependencia.
    fn into_value(self) -> Self::Value;
}

impl<T> DiPresent for Present<T> {
    type Value = T;

    #[inline]
    fn into_value(self) -> T {
        self.0
    }
}

/// Define un builder DI type-state para un conjunto de dependencias.
///
/// Genera:
/// 1. `pub struct <Name><campo1 = Missing, campo2 = Missing, ...>` con campos
///    privados tipados por los type params (type-state por slot).
/// 2. `impl` de `.build()` gated por `DiPresent` en todos los slots: el
///    usuario declara `build(a, b, ...) -> Tipo { ... }` y recibe cada dep
///    desenvuelta como binding (nunca `self` — ver docs del módulo).
/// 3. Un `impl` por dependencia con el método `with_x` correspondiente,
///    existente sólo cuando ese slot es `Missing`, que retorna el builder
///    con ese slot en `Present<Tipo>`.
/// 4. `new()` sobre la instanciación all-`Missing`.
///
/// Ver docs del módulo para la sintaxis completa y el invariante.
#[macro_export]
macro_rules! define_di_builder {
    (
        $(#[$smeta:meta])*
        $vis:vis struct $name:ident {
            $(
                $(#[$fm:meta])*
                $mname:ident => $fname:ident : $fty:ty
            ),+ $(,)?
        }
        $(#[$bmeta:meta])*
        build ( $($pname:ident),+ ) -> $ret:ty $body:block
    ) => {
        $(#[$smeta])*
        // Los type params toman el nombre del campo (snake_case) — es lo que
        // permite que el muncher posicional resuelva cada slot sin crate de
        // concat de idents. `non_camel_case_types` se suprime sólo acá.
        #[allow(non_camel_case_types)]
        $vis struct $name<$($fname = $crate::common::di_builder::Missing),*> {
            $($fname: $fname),*
        }

        // `.build()` existe SÓLO cuando todos los slots son `Present<T>`
        // (único implementador de `DiPresent`). Con cualquier slot en
        // `Missing` este impl no aplica y el método no resuelve → error de
        // compilación "no method named `build`".
        #[allow(non_camel_case_types)]
        impl<$($fname: $crate::common::di_builder::DiPresent<Value = $fty>),*> $name<$($fname),*> {
            $(#[$bmeta])*
            pub fn build(self) -> $ret {
                // Desenvuelve cada slot (orden de declaración) y liga los
                // valores a los nombres que el usuario declaró en
                // `build(a, b, ...)`. Se usa `let`-destructuring en vez de
                // `self.` en el cuerpo porque `self` no atraviesa la
                // higiene de macros (el `self` del usuario no resuelve
                // contra el `self` del método generado).
                let ($($pname),*) = ($($crate::common::di_builder::DiPresent::into_value(self.$fname)),*);
                $body
            }
        }

        $crate::__di_builder_withs! {
            @withs
            $name;
            done = [];
            fields = [ $($(#[$fm])* $mname => $fname : $fty),+ ]
        }
    };
}

/// Muncher interno de [`define_di_builder`]: emite un `impl` por
/// dependencia con su método `with_x` y, al agotar los campos, el `impl`
/// de `new()` sobre la instanciación all-`Missing`.
///
/// Estado acumulado:
/// - `done`: nombres de campo ya procesados (sus type params quedan
///   genéricos en los impls siguientes).
/// - `fields`: triples `with_x => campo: Tipo` pendientes.
///
/// El `impl` de `new()` usa `$name` sin argumentos de tipo: los defaults
/// de los type params (`= Missing`) aplican y la instanciación resulta
/// all-`Missing` sin necesidad de listar `Missing` N veces.
#[doc(hidden)]
#[macro_export]
macro_rules! __di_builder_withs {
    // Caso base: no quedan campos → emitir `new()`.
    (
        @withs $name:ident;
        done = [ $($done:ident),* ];
        fields = []
    ) => {
        #[allow(non_camel_case_types)]
        impl $name {
            /// Crea el builder con todos los slots en `Missing`.
            pub fn new() -> Self {
                Self {
                    $($done: $crate::common::di_builder::Missing),*
                }
            }
        }
    };
    // Paso: emitir `with_<mname>` para el primer campo pendiente y recursar.
    (
        @withs $name:ident;
        done = [ $($done:ident),* ];
        fields = [
            $(#[$fm:meta])*
            $mname:ident => $fname:ident : $fty:ty
            $(
                , $(#[$rfm:meta])* $rmname:ident => $rfname:ident : $rty:ty
            )*
            $(,)?
        ]
    ) => {
        // El self-type fija `Missing` en la posición de ESTE slot: el método
        // sólo existe si ese slot está vacío (set-once). Los demás slots
        // quedan genéricos → se puede cablear en cualquier orden.
        #[allow(non_camel_case_types)]
        impl<$($done,)* $($rfname,)*>
            $name<$($done,)* $crate::common::di_builder::Missing, $($rfname,)*>
        {
            $(#[$fm])*
            pub fn $mname(
                self,
                value: $fty,
            ) -> $name<
                $($done,)*
                $crate::common::di_builder::Present<$fty>,
                $($rfname,)*
            > {
                $name {
                    $fname: $crate::common::di_builder::Present(value),
                    $($done: self.$done,)*
                    $($rfname: self.$rfname,)*
                }
            }
        }

        $crate::__di_builder_withs! {
            @withs $name;
            done = [ $($done,)* $fname ];
            fields = [ $($(#[$rfm])* $rmname => $rfname : $rty),* ]
        }
    };
}

#[cfg(test)]
mod tests {
    use super::*;

    // --- Fixture: builder de juguete con 3 deps (orden mezclado de tipos).

    #[derive(Debug, PartialEq)]
    pub struct Engine(pub u32);
    #[derive(Debug, PartialEq)]
    pub struct Bridge(pub &'static str);
    #[derive(Debug, PartialEq)]
    pub struct Widget {
        pub engine: Engine,
        pub bridge: Option<Bridge>,
        pub name: String,
    }

    crate::define_di_builder! {
        /// Builder de juguete para tests del type-state.
        pub struct WidgetBuilder {
            /// Motor requerido.
            with_engine => engine: Engine,
            /// Bridge opcional en runtime (Option dentro del slot requerido).
            with_bridge => bridge: Option<Bridge>,
            /// Nombre requerido.
            with_name => name: String,
        }

        /// Ensambla el widget.
        build(engine, bridge, name) -> Widget {
            Widget { engine, bridge, name }
        }
    }

    #[test]
    fn complete_wiring_produces_struct() {
        let w = WidgetBuilder::new()
            .with_engine(Engine(7))
            .with_bridge(Some(Bridge("b")))
            .with_name("w".to_string())
            .build();
        assert_eq!(w.engine, Engine(7));
        assert_eq!(w.bridge, Some(Bridge("b")));
        assert_eq!(w.name, "w");
    }

    #[test]
    fn wiring_order_is_free() {
        // Orden inverso: cada with_x retorna un tipo distinto y la cadena
        // sigue compilando hasta completar todos los slots.
        let w = WidgetBuilder::new()
            .with_name("n".to_string())
            .with_bridge(None)
            .with_engine(Engine(1))
            .build();
        assert_eq!(w.name, "n");
        assert_eq!(w.bridge, None);
    }

    #[test]
    fn intermediate_states_are_distinct_types() {
        // Cada with_x produce un tipo distinto: las dos cadenas de abajo
        // tienen tipos intermedios diferentes y convergen al final.
        let a = WidgetBuilder::new()
            .with_engine(Engine(2))
            .with_name("a".to_string());
        let b = WidgetBuilder::new()
            .with_name("b".to_string())
            .with_engine(Engine(3));
        let wa = a.with_bridge(None).build();
        let wb = b.with_bridge(Some(Bridge("x"))).build();
        assert_eq!(wa.engine, Engine(2));
        assert_eq!(wb.engine, Engine(3));
    }

    #[test]
    fn present_and_missing_basics() {
        assert_eq!(Present(41).into_inner(), 41);
        assert_eq!(Present(String::from("s")).get(), "s");
        let _m = Missing;
        // `Missing` NO implementa `DiPresent`: esto no compila si se
        // des-comenta (es la mitad del invariante de build()):
        // fn assert_di_present<T: DiPresent>(_: &T) {}
        // assert_di_present(&Missing);
    }
}
