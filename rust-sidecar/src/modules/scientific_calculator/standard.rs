//! Standard Calculator Mode - Basic arithmetic operations
//!
//! Implements:
//! - Basic arithmetic: +, -, *, /, %
//! - Memory operations: MC, MR, M+, M-
//! - Parentheses and order of operations
//! - History tracking

use super::types::{CalculatorInput, CalculatorOutput};
use std::time::Instant;

/// Calculate standard arithmetic expression
pub fn calculate_standard(input: &CalculatorInput) -> Result<CalculatorOutput, String> {
    let start = Instant::now();

    // Validate input
    if input.expression.trim().is_empty() {
        return Err("Expression cannot be empty".to_string());
    }

    // Parse and evaluate expression
    let result = evaluate_expression(&input.expression)?;

    // Create output
    let output = CalculatorOutput::new(
        result,
        input.expression.clone(),
        start.elapsed().as_millis() as u64,
    );

    Ok(output)
}

/// Evaluate arithmetic expression with full operator precedence and parentheses
pub fn evaluate_expression(expr: &str) -> Result<f64, String> {
    let mut parser = ExprParser::new(expr);
    let result = parser.parse_expression()?;
    parser.skip_whitespace();
    if parser.peek().is_some() {
        return Err(format!(
            "Unexpected character '{}' in expression",
            parser.peek().unwrap()
        ));
    }
    Ok(result)
}

struct ExprParser<'a> {
    chars: std::iter::Peekable<std::str::Chars<'a>>,
}

impl<'a> ExprParser<'a> {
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

    // Expr = Term ( ('+' | '-') Term )*
    fn parse_expression(&mut self) -> Result<f64, String> {
        let mut left = self.parse_term()?;

        loop {
            self.skip_whitespace();
            match self.peek() {
                Some('+') => {
                    self.next();
                    let right = self.parse_term()?;
                    left += right;
                }
                Some('-') => {
                    self.next();
                    let right = self.parse_term()?;
                    left -= right;
                }
                _ => break,
            }
        }

        Ok(left)
    }

    // Term = Power ( ('*' | '/' | '%') Power )*
    fn parse_term(&mut self) -> Result<f64, String> {
        let mut left = self.parse_power()?;

        loop {
            self.skip_whitespace();
            match self.peek() {
                Some('*') => {
                    self.next();
                    let right = self.parse_power()?;
                    left *= right;
                }
                Some('/') => {
                    self.next();
                    let right = self.parse_power()?;
                    if right == 0.0 {
                        return Err("Division by zero".to_string());
                    }
                    left /= right;
                }
                Some('%') => {
                    self.next();
                    let right = self.parse_power()?;
                    if right == 0.0 {
                        return Err("Modulo by zero".to_string());
                    }
                    left %= right;
                }
                _ => break,
            }
        }

        Ok(left)
    }

    // Power = Factor ( '^' Factor )* (right-associative handled)
    fn parse_power(&mut self) -> Result<f64, String> {
        let base = self.parse_factor()?;

        self.skip_whitespace();
        if self.peek() == Some('^') {
            self.next();
            let exponent = self.parse_power()?; // recursive for right-associativity
            Ok(base.powf(exponent))
        } else {
            Ok(base)
        }
    }

    // Factor = [ '+' | '-' ] Primary
    fn parse_factor(&mut self) -> Result<f64, String> {
        self.skip_whitespace();

        if let Some('+') = self.peek() {
            self.next();
            return self.parse_factor();
        }

        if let Some('-') = self.peek() {
            self.next();
            let factor = self.parse_factor()?;
            return Ok(-factor);
        }

        self.parse_primary()
    }

    // Primary = '(' Expr ')' | Number
    fn parse_primary(&mut self) -> Result<f64, String> {
        self.skip_whitespace();

        match self.peek() {
            Some('(') => {
                self.next();
                let val = self.parse_expression()?;
                self.skip_whitespace();
                if self.peek() == Some(')') {
                    self.next();
                    Ok(val)
                } else {
                    Err("Missing closing parenthesis ')'".to_string())
                }
            }
            Some(c) if c.is_ascii_digit() || c == '.' => self.parse_number(),
            Some(c) => Err(format!("Unexpected character '{}'", c)),
            None => Err("Unexpected end of expression".to_string()),
        }
    }

    fn parse_number(&mut self) -> Result<f64, String> {
        let mut num_str = String::new();
        let mut has_dot = false;

        while let Some(c) = self.peek() {
            if c.is_ascii_digit() {
                num_str.push(c);
                self.next();
            } else if c == '.' && !has_dot {
                has_dot = true;
                num_str.push(c);
                self.next();
            } else {
                break;
            }
        }

        num_str
            .parse::<f64>()
            .map_err(|e| format!("Invalid number '{}': {}", num_str, e))
    }
}

#[cfg(test)]
mod tests {
    use super::super::types::CalculationMode;
    use super::*;

    #[test]
    fn test_basic_addition() {
        let input = CalculatorInput {
            mode: CalculationMode::Standard,
            expression: "1+2".to_string(),
            angle_mode: None,
        };

        let result = calculate_standard(&input).unwrap();
        assert_eq!(result.result, 3.0);
    }

    #[test]
    fn test_basic_subtraction() {
        let input = CalculatorInput {
            mode: CalculationMode::Standard,
            expression: "5-3".to_string(),
            angle_mode: None,
        };

        let result = calculate_standard(&input).unwrap();
        assert_eq!(result.result, 2.0);
    }

    #[test]
    fn test_basic_multiplication() {
        let input = CalculatorInput {
            mode: CalculationMode::Standard,
            expression: "4*3".to_string(),
            angle_mode: None,
        };

        let result = calculate_standard(&input).unwrap();
        assert_eq!(result.result, 12.0);
    }

    #[test]
    fn test_basic_division() {
        let input = CalculatorInput {
            mode: CalculationMode::Standard,
            expression: "10/2".to_string(),
            angle_mode: None,
        };

        let result = calculate_standard(&input).unwrap();
        assert_eq!(result.result, 5.0);
    }

    #[test]
    fn test_division_by_zero() {
        let input = CalculatorInput {
            mode: CalculationMode::Standard,
            expression: "10/0".to_string(),
            angle_mode: None,
        };

        let result = calculate_standard(&input);
        assert!(result.is_err());
    }

    #[test]
    fn test_single_number() {
        let input = CalculatorInput {
            mode: CalculationMode::Standard,
            expression: "42".to_string(),
            angle_mode: None,
        };

        let result = calculate_standard(&input).unwrap();
        assert_eq!(result.result, 42.0);
    }

    #[test]
    fn test_empty_expression() {
        let input = CalculatorInput {
            mode: CalculationMode::Standard,
            expression: "".to_string(),
            angle_mode: None,
        };

        let result = calculate_standard(&input);
        assert!(result.is_err());
    }

    #[test]
    fn test_operator_precedence() {
        // Multiplications and divisions must execute before addition and subtraction
        assert_eq!(evaluate_expression("1 + 2 * 3").unwrap(), 7.0);
        assert_eq!(evaluate_expression("10 - 4 / 2").unwrap(), 8.0);
        assert_eq!(evaluate_expression("10 - 3 - 2").unwrap(), 5.0);
        assert_eq!(evaluate_expression("2 * 3 + 4 * 5").unwrap(), 26.0);
    }

    #[test]
    fn test_parentheses_and_nesting() {
        assert_eq!(evaluate_expression("(1 + 2) * 3").unwrap(), 9.0);
        assert_eq!(evaluate_expression("((2 + 3) * (4 - 1)) / 5").unwrap(), 3.0);
    }

    #[test]
    fn test_power_and_unary() {
        assert_eq!(evaluate_expression("2 ^ 3").unwrap(), 8.0);
        assert_eq!(evaluate_expression("-5 + 3").unwrap(), -2.0);
        assert_eq!(evaluate_expression("2 * -3").unwrap(), -6.0);
    }
}
