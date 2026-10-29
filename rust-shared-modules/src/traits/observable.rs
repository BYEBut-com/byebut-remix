//! Trait Observable - Contrato compartido para observer pattern
//!
//! Define la interfaz para observable/subscriber pattern

pub trait Observable {
    type Event;

    fn observe(&self) -> impl std::future::Future<Output = Self::Event> + Send;
    fn subscribe(&mut self, observer: Box<dyn Fn(Self::Event) + Send>);
}
