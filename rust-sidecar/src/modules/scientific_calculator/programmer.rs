//! Programmer Calculator Mode - Base conversions and bitwise operations
//!
//! Implements:
//! - Base conversions: HEX, DEC, OCT, BIN
//! - Bitwise operations: AND, OR, XOR, NOT, shifts
//! - Input validation per base

use super::types::{CalculatorInput, CalculatorOutput};
use std::time::Instant;

/// Number base
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum NumberBase {
    Hexadecimal,
    Decimal,
    Octal,
    Binary,
}

impl NumberBase {
    /// Parse string to number in this base
    pub fn parse(&self, s: &str) -> Result<u64, String> {
        match self {
            NumberBase::Hexadecimal => u64::from_str_radix(s.trim_start_matches("0x"), 16)
                .map_err(|_| format!("Invalid hex: {}", s)),
            NumberBase::Decimal => s
                .parse::<u64>()
                .map_err(|_| format!("Invalid decimal: {}", s)),
            NumberBase::Octal => u64::from_str_radix(s.trim_start_matches("0o"), 8)
                .map_err(|_| format!("Invalid octal: {}", s)),
            NumberBase::Binary => u64::from_str_radix(s.trim_start_matches("0b"), 2)
                .map_err(|_| format!("Invalid binary: {}", s)),
        }
    }

    /// Format number in this base
    pub fn format(&self, value: u64) -> String {
        match self {
            NumberBase::Hexadecimal => format!("0x{:X}", value),
            NumberBase::Decimal => format!("{}", value),
            NumberBase::Octal => format!("0o{:o}", value),
            NumberBase::Binary => format!("0b{:b}", value),
        }
    }

    /// Validate if string is valid for this base
    pub fn is_valid(&self, s: &str) -> bool {
        self.parse(s).is_ok()
    }
}

/// Calculate programmer expression
pub fn calculate_programmer(input: &CalculatorInput) -> Result<CalculatorOutput, String> {
    let start = Instant::now();

    // Validate input
    if input.expression.trim().is_empty() {
        return Err("Expression cannot be empty".to_string());
    }

    // Parse and evaluate programmer expression
    let result = evaluate_programmer_expression(&input.expression)?;

    // Create output
    let output = CalculatorOutput::new(
        result as f64,
        input.expression.clone(),
        start.elapsed().as_millis() as u64,
    );

    Ok(output)
}

/// Evaluate programmer expression with bitwise operations, shifts, arithmetic, and base literals
pub fn evaluate_programmer_expression(expr: &str) -> Result<u64, String> {
    let mut parser = ProgrammerExprParser::new(expr);
    let result = parser.parse_or()?;
    parser.skip_whitespace();
    if parser.peek().is_some() {
        return Err(format!(
            "Unexpected character '{}' in programmer expression",
            parser.peek().unwrap()
        ));
    }
    Ok(result)
}

struct ProgrammerExprParser<'a> {
    chars: std::iter::Peekable<std::str::Chars<'a>>,
}

impl<'a> ProgrammerExprParser<'a> {
    fn new(input: &'a str) -> Self {
        Self {
            chars: input.chars().peekable(),
        }
    }

    fn peek(&mut self) -> Option<char> {
        self.chars.peek().copied()
    }

    fn next(&mut self) -> Option<char> {
        self.chars.next()
    }

    fn skip_whitespace(&mut self) {
        while let Some(c) = self.peek() {
            if c.is_whitespace() {
                self.next();
            } else {
                break;
            }
        }
    }

    // Level 1: Bitwise OR '|'
    fn parse_or(&mut self) -> Result<u64, String> {
        let mut left = self.parse_xor()?;

        loop {
            self.skip_whitespace();
            if self.peek() == Some('|') {
                self.next();
                let right = self.parse_xor()?;
                left |= right;
            } else {
                break;
            }
        }

        Ok(left)
    }

    // Level 2: Bitwise XOR '^'
    fn parse_xor(&mut self) -> Result<u64, String> {
        let mut left = self.parse_and()?;

        loop {
            self.skip_whitespace();
            if self.peek() == Some('^') {
                self.next();
                let right = self.parse_and()?;
                left ^= right;
            } else {
                break;
            }
        }

        Ok(left)
    }

    // Level 3: Bitwise AND '&'
    fn parse_and(&mut self) -> Result<u64, String> {
        let mut left = self.parse_shifts()?;

        loop {
            self.skip_whitespace();
            if self.peek() == Some('&') {
                self.next();
                let right = self.parse_shifts()?;
                left &= right;
            } else {
                break;
            }
        }

        Ok(left)
    }

    // Level 4: Shifts '<<', '>>'
    fn parse_shifts(&mut self) -> Result<u64, String> {
        let mut left = self.parse_add_sub()?;

        loop {
            self.skip_whitespace();
            if self.peek() == Some('<') {
                self.next();
                if self.peek() == Some('<') {
                    self.next();
                    let right = self.parse_add_sub()?;
                    left = left.wrapping_shl(right as u32);
                } else {
                    return Err("Expected '<<'".to_string());
                }
            } else if self.peek() == Some('>') {
                self.next();
                if self.peek() == Some('>') {
                    self.next();
                    let right = self.parse_add_sub()?;
                    left = left.wrapping_shr(right as u32);
                } else {
                    return Err("Expected '>>'".to_string());
                }
            } else {
                break;
            }
        }

        Ok(left)
    }

    // Level 5: Addition & Subtraction '+', '-'
    fn parse_add_sub(&mut self) -> Result<u64, String> {
        let mut left = self.parse_mul_div()?;

        loop {
            self.skip_whitespace();
            match self.peek() {
                Some('+') => {
                    self.next();
                    let right = self.parse_mul_div()?;
                    left = left.wrapping_add(right);
                }
                Some('-') => {
                    self.next();
                    let right = self.parse_mul_div()?;
                    left = left.wrapping_sub(right);
                }
                _ => break,
            }
        }

        Ok(left)
    }

    // Level 6: Multiplication, Division, Modulo '*', '/', '%'
    fn parse_mul_div(&mut self) -> Result<u64, String> {
        let mut left = self.parse_unary()?;

        loop {
            self.skip_whitespace();
            match self.peek() {
                Some('*') => {
                    self.next();
                    let right = self.parse_unary()?;
                    left = left.wrapping_mul(right);
                }
                Some('/') => {
                    self.next();
                    let right = self.parse_unary()?;
                    if right == 0 {
                        return Err("Division by zero".to_string());
                    }
                    left /= right;
                }
                Some('%') => {
                    self.next();
                    let right = self.parse_unary()?;
                    if right == 0 {
                        return Err("Modulo by zero".to_string());
                    }
                    left %= right;
                }
                _ => break,
            }
        }

        Ok(left)
    }

    // Level 7: Unary '~'
    fn parse_unary(&mut self) -> Result<u64, String> {
        self.skip_whitespace();

        if self.peek() == Some('~') {
            self.next();
            let val = self.parse_unary()?;
            return Ok(!val);
        }

        self.parse_primary()
    }

    // Level 8: Primary '(' Expr ')' or Number
    fn parse_primary(&mut self) -> Result<u64, String> {
        self.skip_whitespace();

        match self.peek() {
            Some('(') => {
                self.next();
                let val = self.parse_or()?;
                self.skip_whitespace();
                if self.peek() == Some(')') {
                    self.next();
                    Ok(val)
                } else {
                    Err("Missing closing parenthesis ')'".to_string())
                }
            }
            Some(c) if c.is_ascii_alphanumeric() => self.parse_literal(),
            Some(c) => Err(format!("Unexpected character '{}'", c)),
            None => Err("Unexpected end of expression".to_string()),
        }
    }

    fn parse_literal(&mut self) -> Result<u64, String> {
        let mut token = String::new();

        while let Some(c) = self.peek() {
            if c.is_ascii_alphanumeric() || c == '_' {
                if c != '_' {
                    token.push(c);
                }
                self.next();
            } else {
                break;
            }
        }

        let lower = token.to_ascii_lowercase();
        if let Some(digits) = lower.strip_prefix("0x") {
            u64::from_str_radix(digits, 16)
                .map_err(|e| format!("Invalid hex literal '{}': {}", token, e))
        } else if let Some(digits) = lower.strip_prefix("0b") {
            u64::from_str_radix(digits, 2)
                .map_err(|e| format!("Invalid binary literal '{}': {}", token, e))
        } else if let Some(digits) = lower.strip_prefix("0o") {
            u64::from_str_radix(digits, 8)
                .map_err(|e| format!("Invalid octal literal '{}': {}", token, e))
        } else {
            lower
                .parse::<u64>()
                .map_err(|e| format!("Invalid decimal literal '{}': {}", token, e))
        }
    }
}

/// Bitwise AND
pub fn bitwise_and(a: u64, b: u64) -> u64 {
    a & b
}

/// Bitwise OR
pub fn bitwise_or(a: u64, b: u64) -> u64 {
    a | b
}

/// Bitwise XOR
pub fn bitwise_xor(a: u64, b: u64) -> u64 {
    a ^ b
}

/// Bitwise NOT
pub fn bitwise_not(a: u64) -> u64 {
    !a
}

/// Left shift
pub fn left_shift(a: u64, shift: u32) -> u64 {
    a << shift
}

/// Right shift
pub fn right_shift(a: u64, shift: u32) -> u64 {
    a >> shift
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_hex_parse() {
        assert_eq!(NumberBase::Hexadecimal.parse("0xFF").unwrap(), 255);
        assert_eq!(NumberBase::Hexadecimal.parse("0x10").unwrap(), 16);
    }

    #[test]
    fn test_decimal_parse() {
        assert_eq!(NumberBase::Decimal.parse("100").unwrap(), 100);
        assert_eq!(NumberBase::Decimal.parse("0").unwrap(), 0);
    }

    #[test]
    fn test_octal_parse() {
        assert_eq!(NumberBase::Octal.parse("0o10").unwrap(), 8);
        assert_eq!(NumberBase::Octal.parse("0o77").unwrap(), 63);
    }

    #[test]
    fn test_binary_parse() {
        assert_eq!(NumberBase::Binary.parse("0b1010").unwrap(), 10);
        assert_eq!(NumberBase::Binary.parse("0b1111").unwrap(), 15);
    }

    #[test]
    fn test_format() {
        assert_eq!(NumberBase::Hexadecimal.format(255), "0xFF");
        assert_eq!(NumberBase::Decimal.format(100), "100");
        assert_eq!(NumberBase::Octal.format(8), "0o10");
        assert_eq!(NumberBase::Binary.format(10), "0b1010");
    }

    #[test]
    fn test_bitwise_operations() {
        assert_eq!(bitwise_and(0b1100, 0b1010), 0b1000);
        assert_eq!(bitwise_or(0b1100, 0b1010), 0b1110);
        assert_eq!(bitwise_xor(0b1100, 0b1010), 0b0110);
    }

    #[test]
    fn test_compound_programmer_expressions() {
        // 0xFF & 0x0F = 15
        assert_eq!(evaluate_programmer_expression("0xFF & 0x0F").unwrap(), 0x0F);

        // 0b1010 | 0b0101 = 0b1111 = 15
        assert_eq!(
            evaluate_programmer_expression("0b1010 | 0b0101").unwrap(),
            15
        );

        // 0x10 << 2 = 64
        assert_eq!(evaluate_programmer_expression("0x10 << 2").unwrap(), 64);

        // 0x40 >> 2 = 16
        assert_eq!(evaluate_programmer_expression("0x40 >> 2").unwrap(), 16);

        // (0xFF ^ 0x0F) & 0xF0 = 0xF0 = 240
        assert_eq!(
            evaluate_programmer_expression("(0xFF ^ 0x0F) & 0xF0").unwrap(),
            240
        );

        // Mixed bases and arithmetic: 0x10 + 0b1010 + 5 = 16 + 10 + 5 = 31
        assert_eq!(
            evaluate_programmer_expression("0x10 + 0b1010 + 5").unwrap(),
            31
        );
    }
}
