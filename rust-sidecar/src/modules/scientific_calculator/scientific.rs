//! Scientific Calculator Mode - Advanced mathematical operations
//!
//! Implements:
//! - Trigonometric functions: sin, cos, tan, asin, acos, atan
//! - Logarithmic functions: log (base 10), ln (base e)
//! - Power functions: xʸ, x², x³, √, ∛
//! - Factorial and other advanced functions
//! - Angle mode support (degrees/radians)

use super::types::{CalculatorInput, CalculatorOutput};
use super::AngleMode;
use std::time::Instant;

/// Calculate scientific expression
pub fn calculate_scientific(
    input: &CalculatorInput,
    angle_mode: AngleMode,
) -> Result<CalculatorOutput, String> {
    let start = Instant::now();

    // Validate input
    if input.expression.trim().is_empty() {
        return Err("Expression cannot be empty".to_string());
    }

    // Parse and evaluate scientific expression
    let result = evaluate_scientific_expression(&input.expression, angle_mode)?;

    // Create output
    let output = CalculatorOutput::new(
        result,
        input.expression.clone(),
        start.elapsed().as_millis() as u64,
    );

    Ok(output)
}

/// Evaluate scientific expression
pub fn evaluate_scientific_expression(expr: &str, angle_mode: AngleMode) -> Result<f64, String> {
    let mut parser = ScientificExprParser::new(expr, angle_mode);
    let result = parser.parse_expression()?;
    parser.skip_whitespace();
    if parser.peek().is_some() {
        return Err(format!(
            "Unexpected character '{}' in scientific expression",
            parser.peek().unwrap()
        ));
    }
    Ok(result)
}

struct ScientificExprParser<'a> {
    chars: std::iter::Peekable<std::str::Chars<'a>>,
    angle_mode: AngleMode,
}

impl<'a> ScientificExprParser<'a> {
    fn new(input: &'a str, angle_mode: AngleMode) -> Self {
        Self {
            chars: input.chars().peekable(),
            angle_mode,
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

    // Power = PostfixFactor ( '^' Factor )*
    fn parse_power(&mut self) -> Result<f64, String> {
        let base = self.parse_postfix_factor()?;

        self.skip_whitespace();
        if self.peek() == Some('^') {
            self.next();
            let exponent = self.parse_power()?;
            Ok(base.powf(exponent))
        } else {
            Ok(base)
        }
    }

    // PostfixFactor = Factor ('!')?
    fn parse_postfix_factor(&mut self) -> Result<f64, String> {
        let mut val = self.parse_factor()?;

        self.skip_whitespace();
        while self.peek() == Some('!') {
            self.next();
            val = factorial(val);
            if val.is_nan() {
                return Err("Factorial undefined for negative or non-integer numbers".to_string());
            }
        }

        Ok(val)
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

    // Primary = '(' Expr ')' | FunctionCall | Constant | Number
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
            Some(c) if c.is_alphabetic() => self.parse_identifier_or_function(),
            Some(c) if c.is_ascii_digit() || c == '.' => self.parse_number(),
            Some(c) => Err(format!("Unexpected character '{}'", c)),
            None => Err("Unexpected end of expression".to_string()),
        }
    }

    fn parse_identifier_or_function(&mut self) -> Result<f64, String> {
        let mut name = String::new();
        while let Some(c) = self.peek() {
            if c.is_alphanumeric() || c == '_' {
                name.push(c.to_ascii_lowercase());
                self.next();
            } else {
                break;
            }
        }

        self.skip_whitespace();

        // Check for constant
        if self.peek() != Some('(') {
            match name.as_str() {
                "pi" => return Ok(std::f64::consts::PI),
                "e" => return Ok(std::f64::consts::E),
                _ => return Err(format!("Unknown constant or variable '{}'", name)),
            }
        }

        // Must be a function call: function_name '(' args ')'
        self.next(); // consume '('
        let arg = self.parse_expression()?;
        self.skip_whitespace();
        if self.peek() != Some(')') {
            return Err(format!(
                "Expected ')' after argument of function '{}'",
                name
            ));
        }
        self.next(); // consume ')'

        match name.as_str() {
            "sin" => Ok(sin(arg, self.angle_mode)),
            "cos" => Ok(cos(arg, self.angle_mode)),
            "tan" => Ok(tan(arg, self.angle_mode)),
            "asin" => Ok(asin(arg, self.angle_mode)),
            "acos" => Ok(acos(arg, self.angle_mode)),
            "atan" => Ok(atan(arg, self.angle_mode)),
            "sinh" => Ok(arg.sinh()),
            "cosh" => Ok(arg.cosh()),
            "tanh" => Ok(arg.tanh()),
            "log" | "log10" => {
                let res = log10(arg);
                if res.is_nan() {
                    Err("Logarithm undefined for non-positive values".to_string())
                } else {
                    Ok(res)
                }
            }
            "ln" => {
                let res = ln(arg);
                if res.is_nan() {
                    Err("Natural logarithm undefined for non-positive values".to_string())
                } else {
                    Ok(res)
                }
            }
            "log2" => {
                if arg <= 0.0 {
                    Err("Log2 undefined for non-positive values".to_string())
                } else {
                    Ok(arg.log2())
                }
            }
            "sqrt" => {
                let res = sqrt(arg);
                if res.is_nan() {
                    Err("Square root undefined for negative values".to_string())
                } else {
                    Ok(res)
                }
            }
            "cbrt" => Ok(cbrt(arg)),
            "abs" => Ok(abs(arg)),
            "exp" => Ok(exp(arg)),
            "floor" => Ok(arg.floor()),
            "ceil" => Ok(arg.ceil()),
            "round" => Ok(arg.round()),
            "fact" | "factorial" => {
                let res = factorial(arg);
                if res.is_nan() {
                    Err("Factorial undefined for negative or non-integer values".to_string())
                } else {
                    Ok(res)
                }
            }
            _ => Err(format!("Unknown function '{}'", name)),
        }
    }

    fn parse_number(&mut self) -> Result<f64, String> {
        let mut num_str = String::new();
        let mut has_dot = false;
        let mut has_exp = false;

        while let Some(c) = self.peek() {
            if c.is_ascii_digit() {
                num_str.push(c);
                self.next();
            } else if c == '.' && !has_dot && !has_exp {
                has_dot = true;
                num_str.push(c);
                self.next();
            } else if (c == 'e' || c == 'E') && !has_exp {
                has_exp = true;
                num_str.push(c);
                self.next();
                if let Some(next_c) = self.peek() {
                    if next_c == '+' || next_c == '-' {
                        num_str.push(next_c);
                        self.next();
                    }
                }
            } else {
                break;
            }
        }

        num_str
            .parse::<f64>()
            .map_err(|e| format!("Invalid number '{}': {}", num_str, e))
    }
}

/// Convert degrees to radians if needed
fn to_radians(degrees: f64, angle_mode: AngleMode) -> f64 {
    match angle_mode {
        AngleMode::Degrees => degrees.to_radians(),
        AngleMode::Radians => degrees,
    }
}

/// Convert radians to degrees if needed
fn to_degrees(radians: f64, angle_mode: AngleMode) -> f64 {
    match angle_mode {
        AngleMode::Degrees => radians,
        AngleMode::Radians => radians.to_degrees(),
    }
}

/// Sine function
pub fn sin(value: f64, angle_mode: AngleMode) -> f64 {
    let radians = to_radians(value, angle_mode);
    radians.sin()
}

/// Cosine function
pub fn cos(value: f64, angle_mode: AngleMode) -> f64 {
    let radians = to_radians(value, angle_mode);
    radians.cos()
}

/// Tangent function
pub fn tan(value: f64, angle_mode: AngleMode) -> f64 {
    let radians = to_radians(value, angle_mode);
    radians.tan()
}

/// Arc sine function
pub fn asin(value: f64, angle_mode: AngleMode) -> f64 {
    let radians = value.asin();
    to_degrees(radians, angle_mode)
}

/// Arc cosine function
pub fn acos(value: f64, angle_mode: AngleMode) -> f64 {
    let radians = value.acos();
    to_degrees(radians, angle_mode)
}

/// Arc tangent function
pub fn atan(value: f64, angle_mode: AngleMode) -> f64 {
    let radians = value.atan();
    to_degrees(radians, angle_mode)
}

/// Base-10 logarithm
pub fn log10(value: f64) -> f64 {
    if value <= 0.0 {
        return f64::NAN;
    }
    value.log10()
}

/// Natural logarithm
pub fn ln(value: f64) -> f64 {
    if value <= 0.0 {
        return f64::NAN;
    }
    value.ln()
}

/// Square root
pub fn sqrt(value: f64) -> f64 {
    if value < 0.0 {
        return f64::NAN;
    }
    value.sqrt()
}

/// Cube root
pub fn cbrt(value: f64) -> f64 {
    value.cbrt()
}

/// Power (x^y)
pub fn pow(base: f64, exponent: f64) -> f64 {
    base.powf(exponent)
}

/// Square (x^2)
pub fn square(value: f64) -> f64 {
    value.powi(2)
}

/// Cube (x^3)
pub fn cube(value: f64) -> f64 {
    value.powi(3)
}

/// Factorial
pub fn factorial(n: f64) -> f64 {
    if n < 0.0 || n.fract() != 0.0 {
        return f64::NAN;
    }

    let n = n as u64;
    if n > 20 {
        return f64::INFINITY; // Prevent overflow
    }

    let mut result: u64 = 1;
    for i in 2..=n {
        result *= i;
    }

    result as f64
}

/// Absolute value
pub fn abs(value: f64) -> f64 {
    value.abs()
}

/// Exponential (e^x)
pub fn exp(value: f64) -> f64 {
    value.exp()
}

/// Reciprocal (1/x)
pub fn reciprocal(value: f64) -> f64 {
    if value == 0.0 {
        return f64::INFINITY;
    }
    1.0 / value
}

/// Percentage (x%)
pub fn percentage(value: f64) -> f64 {
    value / 100.0
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_sin_degrees() {
        assert!((sin(0.0, AngleMode::Degrees) - 0.0).abs() < 0.001);
        assert!((sin(90.0, AngleMode::Degrees) - 1.0).abs() < 0.001);
        assert!((sin(180.0, AngleMode::Degrees) - 0.0).abs() < 0.001);
    }

    #[test]
    fn test_sin_radians() {
        assert!((sin(0.0, AngleMode::Radians) - 0.0).abs() < 0.001);
        assert!((sin(std::f64::consts::PI / 2.0, AngleMode::Radians) - 1.0).abs() < 0.001);
        assert!((sin(std::f64::consts::PI, AngleMode::Radians) - 0.0).abs() < 0.001);
    }

    #[test]
    fn test_log10() {
        assert!((log10(1.0) - 0.0).abs() < 0.001);
        assert!((log10(10.0) - 1.0).abs() < 0.001);
        assert!((log10(100.0) - 2.0).abs() < 0.001);
    }

    #[test]
    fn test_log10_invalid() {
        assert!(log10(0.0).is_nan());
        assert!(log10(-1.0).is_nan());
    }

    #[test]
    fn test_sqrt() {
        assert!((sqrt(4.0) - 2.0).abs() < 0.001);
        assert!((sqrt(9.0) - 3.0).abs() < 0.001);
        assert!((sqrt(16.0) - 4.0).abs() < 0.001);
    }

    #[test]
    fn test_sqrt_invalid() {
        assert!(sqrt(-1.0).is_nan());
    }

    #[test]
    fn test_factorial() {
        assert_eq!(factorial(0.0), 1.0);
        assert_eq!(factorial(1.0), 1.0);
        assert_eq!(factorial(5.0), 120.0);
        assert_eq!(factorial(10.0), 3628800.0);
    }

    #[test]
    fn test_factorial_invalid() {
        assert!(factorial(-1.0).is_nan());
        assert!(factorial(1.5).is_nan());
    }

    #[test]
    fn test_factorial_overflow() {
        assert_eq!(factorial(21.0), f64::INFINITY);
    }

    #[test]
    fn test_power() {
        assert!((pow(2.0, 3.0) - 8.0).abs() < 0.001);
        assert!((pow(5.0, 2.0) - 25.0).abs() < 0.001);
        assert!((pow(10.0, 0.0) - 1.0).abs() < 0.001);
    }

    #[test]
    fn test_compound_scientific_expressions() {
        // 2 * sin(30 deg) + 1 = 2 * 0.5 + 1 = 2.0
        let res = evaluate_scientific_expression("2 * sin(30) + 1", AngleMode::Degrees).unwrap();
        assert!((res - 2.0).abs() < 0.001);

        // sqrt(16) + sqrt(9) = 7
        let res = evaluate_scientific_expression("sqrt(16) + sqrt(9)", AngleMode::Degrees).unwrap();
        assert!((res - 7.0).abs() < 0.001);

        // 3! + 4 = 10
        let res = evaluate_scientific_expression("3! + 4", AngleMode::Degrees).unwrap();
        assert!((res - 10.0).abs() < 0.001);

        // log(100) * 5 = 2 * 5 = 10
        let res = evaluate_scientific_expression("log(100) * 5", AngleMode::Degrees).unwrap();
        assert!((res - 10.0).abs() < 0.001);

        // 2 * pi
        let res = evaluate_scientific_expression("2 * pi", AngleMode::Radians).unwrap();
        assert!((res - (2.0 * std::f64::consts::PI)).abs() < 0.001);
    }
}
