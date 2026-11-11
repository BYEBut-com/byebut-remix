pub fn greet(name: &str) -> String {
    format!("Hola, {}!", name)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_greet() {
        let result = greet("mundo");
        assert!(result.contains("mundo"));
    }
}
