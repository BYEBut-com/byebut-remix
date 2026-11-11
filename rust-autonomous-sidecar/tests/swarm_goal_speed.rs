fn test_sum() {
    assert_eq!(3 + 3, 6);
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_sum() {
        assert_eq!(3 + 3, 6);
    }
}
