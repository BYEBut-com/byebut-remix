//! Unit Converters - 13 converter types
//!
//! Implements:
//! - Currency
//! - Volume
//! - Length
//! - Weight/Mass
//! - Temperature
//! - Energy
//! - Area
//! - Speed
//! - Time
//! - Power
//! - Data
//! - Pressure
//! - Angle

use super::types::{ConversionInput, ConversionOutput, ConverterType};

/// Perform unit conversion
pub fn convert(input: &ConversionInput) -> Result<ConversionOutput, String> {
    match input.converter_type {
        ConverterType::Currency => convert_currency(input),
        ConverterType::Volume => convert_volume(input),
        ConverterType::Length => convert_length(input),
        ConverterType::Weight => convert_weight(input),
        ConverterType::Temperature => convert_temperature(input),
        ConverterType::Energy => convert_energy(input),
        ConverterType::Area => convert_area(input),
        ConverterType::Speed => convert_speed(input),
        ConverterType::Time => convert_time(input),
        ConverterType::Power => convert_power(input),
        ConverterType::Data => convert_data(input),
        ConverterType::Pressure => convert_pressure(input),
        ConverterType::Angle => convert_angle(input),
    }
}

/// Currency conversion (placeholder - requires API)
fn convert_currency(input: &ConversionInput) -> Result<ConversionOutput, String> {
    // Placeholder: In production, this would call a currency API
    // For now, we return a 1:1 conversion for demonstration
    Ok(ConversionOutput::new(
        input.value,
        input.from_unit.clone(),
        input.to_unit.clone(),
        1.0,
    ))
}

/// Volume conversion
fn convert_volume(input: &ConversionInput) -> Result<ConversionOutput, String> {
    let liters = to_liters(input.value, &input.from_unit)?;
    let result = from_liters(liters, &input.to_unit)?;
    let rate = result / input.value;

    Ok(ConversionOutput::new(
        result,
        input.from_unit.clone(),
        input.to_unit.clone(),
        rate,
    ))
}

/// Length conversion
fn convert_length(input: &ConversionInput) -> Result<ConversionOutput, String> {
    let meters = to_meters(input.value, &input.from_unit)?;
    let result = from_meters(meters, &input.to_unit)?;

    let rate = result / input.value;
    Ok(ConversionOutput::new(
        result,
        input.from_unit.clone(),
        input.to_unit.clone(),
        rate,
    ))
}

/// Weight conversion
fn convert_weight(input: &ConversionInput) -> Result<ConversionOutput, String> {
    let kg = to_kg(input.value, &input.from_unit)?;
    let result = from_kg(kg, &input.to_unit)?;

    let rate = result / input.value;
    Ok(ConversionOutput::new(
        result,
        input.from_unit.clone(),
        input.to_unit.clone(),
        rate,
    ))
}

/// Temperature conversion
fn convert_temperature(input: &ConversionInput) -> Result<ConversionOutput, String> {
    let celsius = to_celsius(input.value, &input.from_unit)?;
    let result = from_celsius(celsius, &input.to_unit)?;

    let rate = result / input.value;
    Ok(ConversionOutput::new(
        result,
        input.from_unit.clone(),
        input.to_unit.clone(),
        rate,
    ))
}

/// Energy conversion
fn convert_energy(input: &ConversionInput) -> Result<ConversionOutput, String> {
    let joules = to_joules(input.value, &input.from_unit)?;
    let result = from_joules(joules, &input.to_unit)?;

    let rate = result / input.value;
    Ok(ConversionOutput::new(
        result,
        input.from_unit.clone(),
        input.to_unit.clone(),
        rate,
    ))
}

/// Area conversion
fn convert_area(input: &ConversionInput) -> Result<ConversionOutput, String> {
    let sq_meters = to_sq_meters(input.value, &input.from_unit)?;
    let result = from_sq_meters(sq_meters, &input.to_unit)?;

    let rate = result / input.value;
    Ok(ConversionOutput::new(
        result,
        input.from_unit.clone(),
        input.to_unit.clone(),
        rate,
    ))
}

/// Speed conversion
fn convert_speed(input: &ConversionInput) -> Result<ConversionOutput, String> {
    let mps = to_mps(input.value, &input.from_unit)?;
    let result = from_mps(mps, &input.to_unit)?;

    let rate = result / input.value;
    Ok(ConversionOutput::new(
        result,
        input.from_unit.clone(),
        input.to_unit.clone(),
        rate,
    ))
}

/// Time conversion
fn convert_time(input: &ConversionInput) -> Result<ConversionOutput, String> {
    let seconds = to_seconds(input.value, &input.from_unit)?;
    let result = from_seconds(seconds, &input.to_unit)?;

    let rate = result / input.value;
    Ok(ConversionOutput::new(
        result,
        input.from_unit.clone(),
        input.to_unit.clone(),
        rate,
    ))
}

/// Power conversion
fn convert_power(input: &ConversionInput) -> Result<ConversionOutput, String> {
    let watts = to_watts(input.value, &input.from_unit)?;
    let result = from_watts(watts, &input.to_unit)?;

    let rate = result / input.value;
    Ok(ConversionOutput::new(
        result,
        input.from_unit.clone(),
        input.to_unit.clone(),
        rate,
    ))
}

/// Data conversion
fn convert_data(input: &ConversionInput) -> Result<ConversionOutput, String> {
    let bytes = to_bytes(input.value, &input.from_unit)?;
    let result = from_bytes(bytes, &input.to_unit)?;

    let rate = result / input.value;
    Ok(ConversionOutput::new(
        result,
        input.from_unit.clone(),
        input.to_unit.clone(),
        rate,
    ))
}

/// Pressure conversion
fn convert_pressure(input: &ConversionInput) -> Result<ConversionOutput, String> {
    let pascals = to_pascals(input.value, &input.from_unit)?;
    let result = from_pascals(pascals, &input.to_unit)?;

    let rate = result / input.value;
    Ok(ConversionOutput::new(
        result,
        input.from_unit.clone(),
        input.to_unit.clone(),
        rate,
    ))
}

/// Angle conversion
fn convert_angle(input: &ConversionInput) -> Result<ConversionOutput, String> {
    let radians = to_radians(input.value, &input.from_unit)?;
    let result = from_radians(radians, &input.to_unit)?;

    let rate = result / input.value;
    Ok(ConversionOutput::new(
        result,
        input.from_unit.clone(),
        input.to_unit.clone(),
        rate,
    ))
}

// Helper functions for each converter type

fn to_liters(value: f64, unit: &str) -> Result<f64, String> {
    match unit.to_lowercase().as_str() {
        "l" | "liter" | "liters" => Ok(value),
        "ml" | "milliliter" | "milliliters" => Ok(value / 1000.0),
        "gal" | "gallon" | "gallons" => Ok(value * 3.78541),
        "qt" | "quart" | "quarts" => Ok(value * 0.946353),
        "pt" | "pint" | "pints" => Ok(value * 0.473176),
        "cup" | "cups" => Ok(value * 0.236588),
        "floz" | "fluid ounce" | "fluid ounces" => Ok(value * 0.0295735),
        _ => Err(format!("Unknown volume unit: {}", unit)),
    }
}

fn from_liters(value: f64, unit: &str) -> Result<f64, String> {
    match unit.to_lowercase().as_str() {
        "l" | "liter" | "liters" => Ok(value),
        "ml" | "milliliter" | "milliliters" => Ok(value * 1000.0),
        "gal" | "gallon" | "gallons" => Ok(value / 3.78541),
        "qt" | "quart" | "quarts" => Ok(value / 0.946353),
        "pt" | "pint" | "pints" => Ok(value / 0.473176),
        "cup" | "cups" => Ok(value / 0.236588),
        "floz" | "fluid ounce" | "fluid ounces" => Ok(value / 0.0295735),
        _ => Err(format!("Unknown volume unit: {}", unit)),
    }
}

fn to_meters(value: f64, unit: &str) -> Result<f64, String> {
    match unit.to_lowercase().as_str() {
        "m" | "meter" | "meters" => Ok(value),
        "km" | "kilometer" | "kilometers" => Ok(value * 1000.0),
        "cm" | "centimeter" | "centimeters" => Ok(value / 100.0),
        "mm" | "millimeter" | "millimeters" => Ok(value / 1000.0),
        "mi" | "mile" | "miles" => Ok(value * 1609.34),
        "yd" | "yard" | "yards" => Ok(value * 0.9144),
        "ft" | "foot" | "feet" => Ok(value * 0.3048),
        "in" | "inch" | "inches" => Ok(value * 0.0254),
        _ => Err(format!("Unknown length unit: {}", unit)),
    }
}

fn from_meters(value: f64, unit: &str) -> Result<f64, String> {
    match unit.to_lowercase().as_str() {
        "m" | "meter" | "meters" => Ok(value),
        "km" | "kilometer" | "kilometers" => Ok(value / 1000.0),
        "cm" | "centimeter" | "centimeters" => Ok(value * 100.0),
        "mm" | "millimeter" | "millimeters" => Ok(value * 1000.0),
        "mi" | "mile" | "miles" => Ok(value / 1609.34),
        "yd" | "yard" | "yards" => Ok(value / 0.9144),
        "ft" | "foot" | "feet" => Ok(value / 0.3048),
        "in" | "inch" | "inches" => Ok(value / 0.0254),
        _ => Err(format!("Unknown length unit: {}", unit)),
    }
}

fn to_kg(value: f64, unit: &str) -> Result<f64, String> {
    match unit.to_lowercase().as_str() {
        "kg" | "kilogram" | "kilograms" => Ok(value),
        "g" | "gram" | "grams" => Ok(value / 1000.0),
        "mg" | "milligram" | "milligrams" => Ok(value / 1_000_000.0),
        "lb" | "pound" | "pounds" => Ok(value * 0.453592),
        "oz" | "ounce" | "ounces" => Ok(value * 0.0283495),
        _ => Err(format!("Unknown weight unit: {}", unit)),
    }
}

fn from_kg(value: f64, unit: &str) -> Result<f64, String> {
    match unit.to_lowercase().as_str() {
        "kg" | "kilogram" | "kilograms" => Ok(value),
        "g" | "gram" | "grams" => Ok(value * 1000.0),
        "mg" | "milligram" | "milligrams" => Ok(value * 1_000_000.0),
        "lb" | "pound" | "pounds" => Ok(value / 0.453592),
        "oz" | "ounce" | "ounces" => Ok(value / 0.0283495),
        _ => Err(format!("Unknown weight unit: {}", unit)),
    }
}

fn to_celsius(value: f64, unit: &str) -> Result<f64, String> {
    match unit.to_lowercase().as_str() {
        "c" | "celsius" => Ok(value),
        "f" | "fahrenheit" => Ok((value - 32.0) * 5.0 / 9.0),
        "k" | "kelvin" => Ok(value - 273.15),
        _ => Err(format!("Unknown temperature unit: {}", unit)),
    }
}

fn from_celsius(value: f64, unit: &str) -> Result<f64, String> {
    match unit.to_lowercase().as_str() {
        "c" | "celsius" => Ok(value),
        "f" | "fahrenheit" => Ok(value * 9.0 / 5.0 + 32.0),
        "k" | "kelvin" => Ok(value + 273.15),
        _ => Err(format!("Unknown temperature unit: {}", unit)),
    }
}

fn to_joules(value: f64, unit: &str) -> Result<f64, String> {
    match unit.to_lowercase().as_str() {
        "j" | "joule" | "joules" => Ok(value),
        "kj" | "kilojoule" | "kilojoules" => Ok(value * 1000.0),
        "cal" | "calorie" | "calories" => Ok(value * 4.184),
        "kcal" | "kilocalorie" | "kilocalories" => Ok(value * 4184.0),
        "btu" => Ok(value * 1055.06),
        "wh" | "watt hour" | "watt hours" => Ok(value * 3600.0),
        "kwh" | "kilowatt hour" | "kilowatt hours" => Ok(value * 3_600_000.0),
        _ => Err(format!("Unknown energy unit: {}", unit)),
    }
}

fn from_joules(value: f64, unit: &str) -> Result<f64, String> {
    match unit.to_lowercase().as_str() {
        "j" | "joule" | "joules" => Ok(value),
        "kj" | "kilojoule" | "kilojoules" => Ok(value / 1000.0),
        "cal" | "calorie" | "calories" => Ok(value / 4.184),
        "kcal" | "kilocalorie" | "kilocalories" => Ok(value / 4184.0),
        "btu" => Ok(value / 1055.06),
        "wh" | "watt hour" | "watt hours" => Ok(value / 3600.0),
        "kwh" | "kilowatt hour" | "kilowatt hours" => Ok(value / 3_600_000.0),
        _ => Err(format!("Unknown energy unit: {}", unit)),
    }
}

fn to_sq_meters(value: f64, unit: &str) -> Result<f64, String> {
    match unit.to_lowercase().as_str() {
        "m2" | "sqm" | "square meter" | "square meters" => Ok(value),
        "km2" | "sqkm" | "square kilometer" | "square kilometers" => Ok(value * 1_000_000.0),
        "cm2" | "sqcm" | "square centimeter" | "square centimeters" => Ok(value / 10_000.0),
        "ha" | "hectare" | "hectares" => Ok(value * 10_000.0),
        "acre" | "acres" => Ok(value * 4046.86),
        "ft2" | "sqft" | "square foot" | "square feet" => Ok(value * 0.092903),
        "in2" | "sqin" | "square inch" | "square inches" => Ok(value * 0.00064516),
        _ => Err(format!("Unknown area unit: {}", unit)),
    }
}

fn from_sq_meters(value: f64, unit: &str) -> Result<f64, String> {
    match unit.to_lowercase().as_str() {
        "m2" | "sqm" | "square meter" | "square meters" => Ok(value),
        "km2" | "sqkm" | "square kilometer" | "square kilometers" => Ok(value / 1_000_000.0),
        "cm2" | "sqcm" | "square centimeter" | "square centimeters" => Ok(value * 10_000.0),
        "ha" | "hectare" | "hectares" => Ok(value / 10_000.0),
        "acre" | "acres" => Ok(value / 4046.86),
        "ft2" | "sqft" | "square foot" | "square feet" => Ok(value / 0.092903),
        "in2" | "sqin" | "square inch" | "square inches" => Ok(value / 0.00064516),
        _ => Err(format!("Unknown area unit: {}", unit)),
    }
}

fn to_mps(value: f64, unit: &str) -> Result<f64, String> {
    match unit.to_lowercase().as_str() {
        "mps" | "m/s" | "meter per second" | "meters per second" => Ok(value),
        "kph" | "km/h" | "kilometer per hour" | "kilometers per hour" => Ok(value / 3.6),
        "mph" | "mile per hour" | "miles per hour" => Ok(value * 0.44704),
        "fps" | "ft/s" | "foot per second" | "feet per second" => Ok(value * 0.3048),
        "knot" | "knots" => Ok(value * 0.514444),
        _ => Err(format!("Unknown speed unit: {}", unit)),
    }
}

fn from_mps(value: f64, unit: &str) -> Result<f64, String> {
    match unit.to_lowercase().as_str() {
        "mps" | "m/s" | "meter per second" | "meters per second" => Ok(value),
        "kph" | "km/h" | "kilometer per hour" | "kilometers per hour" => Ok(value * 3.6),
        "mph" | "mile per hour" | "miles per hour" => Ok(value / 0.44704),
        "fps" | "ft/s" | "foot per second" | "feet per second" => Ok(value / 0.3048),
        "knot" | "knots" => Ok(value / 0.514444),
        _ => Err(format!("Unknown speed unit: {}", unit)),
    }
}

fn to_seconds(value: f64, unit: &str) -> Result<f64, String> {
    match unit.to_lowercase().as_str() {
        "s" | "sec" | "second" | "seconds" => Ok(value),
        "ms" | "millisecond" | "milliseconds" => Ok(value / 1000.0),
        "us" | "microsecond" | "microseconds" => Ok(value / 1_000_000.0),
        "ns" | "nanosecond" | "nanoseconds" => Ok(value / 1_000_000_000.0),
        "min" | "minute" | "minutes" => Ok(value * 60.0),
        "h" | "hr" | "hour" | "hours" => Ok(value * 3600.0),
        "d" | "day" | "days" => Ok(value * 86_400.0),
        "wk" | "week" | "weeks" => Ok(value * 604_800.0),
        "mo" | "month" | "months" => Ok(value * 2_629_746.0), // Average
        "y" | "yr" | "year" | "years" => Ok(value * 31_557_600.0), // Average
        _ => Err(format!("Unknown time unit: {}", unit)),
    }
}

fn from_seconds(value: f64, unit: &str) -> Result<f64, String> {
    match unit.to_lowercase().as_str() {
        "s" | "sec" | "second" | "seconds" => Ok(value),
        "ms" | "millisecond" | "milliseconds" => Ok(value * 1000.0),
        "us" | "microsecond" | "microseconds" => Ok(value * 1_000_000.0),
        "ns" | "nanosecond" | "nanoseconds" => Ok(value * 1_000_000_000.0),
        "min" | "minute" | "minutes" => Ok(value / 60.0),
        "h" | "hr" | "hour" | "hours" => Ok(value / 3600.0),
        "d" | "day" | "days" => Ok(value / 86_400.0),
        "wk" | "week" | "weeks" => Ok(value / 604_800.0),
        "mo" | "month" | "months" => Ok(value / 2_629_746.0),
        "y" | "yr" | "year" | "years" => Ok(value / 31_557_600.0),
        _ => Err(format!("Unknown time unit: {}", unit)),
    }
}

fn to_watts(value: f64, unit: &str) -> Result<f64, String> {
    match unit.to_lowercase().as_str() {
        "w" | "watt" | "watts" => Ok(value),
        "kw" | "kilowatt" | "kilowatts" => Ok(value * 1000.0),
        "mw" | "megawatt" | "megawatts" => Ok(value * 1_000_000.0),
        "gw" | "gigawatt" | "gigawatts" => Ok(value * 1_000_000_000.0),
        "hp" | "horsepower" => Ok(value * 745.7),
        _ => Err(format!("Unknown power unit: {}", unit)),
    }
}

fn from_watts(value: f64, unit: &str) -> Result<f64, String> {
    match unit.to_lowercase().as_str() {
        "w" | "watt" | "watts" => Ok(value),
        "kw" | "kilowatt" | "kilowatts" => Ok(value / 1000.0),
        "mw" | "megawatt" | "megawatts" => Ok(value / 1_000_000.0),
        "gw" | "gigawatt" | "gigawatts" => Ok(value / 1_000_000_000.0),
        "hp" | "horsepower" => Ok(value / 745.7),
        _ => Err(format!("Unknown power unit: {}", unit)),
    }
}

fn to_bytes(value: f64, unit: &str) -> Result<f64, String> {
    match unit.to_lowercase().as_str() {
        "b" | "byte" | "bytes" => Ok(value),
        "kb" | "kilobyte" | "kilobytes" => Ok(value * 1024.0),
        "mb" | "megabyte" | "megabytes" => Ok(value * 1_048_576.0),
        "gb" | "gigabyte" | "gigabytes" => Ok(value * 1_073_741_824.0),
        "tb" | "terabyte" | "terabytes" => Ok(value * 1_099_511_627_776.0),
        "pb" | "petabyte" | "petabytes" => Ok(value * 1_125_899_906_842_624.0),
        _ => Err(format!("Unknown data unit: {}", unit)),
    }
}

fn from_bytes(value: f64, unit: &str) -> Result<f64, String> {
    match unit.to_lowercase().as_str() {
        "b" | "byte" | "bytes" => Ok(value),
        "kb" | "kilobyte" | "kilobytes" => Ok(value / 1024.0),
        "mb" | "megabyte" | "megabytes" => Ok(value / 1_048_576.0),
        "gb" | "gigabyte" | "gigabytes" => Ok(value / 1_073_741_824.0),
        "tb" | "terabyte" | "terabytes" => Ok(value / 1_099_511_627_776.0),
        "pb" | "petabyte" | "petabytes" => Ok(value / 1_125_899_906_842_624.0),
        _ => Err(format!("Unknown data unit: {}", unit)),
    }
}

fn to_pascals(value: f64, unit: &str) -> Result<f64, String> {
    match unit.to_lowercase().as_str() {
        "pa" | "pascal" | "pascals" => Ok(value),
        "kpa" | "kilopascal" | "kilopascals" => Ok(value * 1000.0),
        "mpa" | "megapascal" | "megapascals" => Ok(value * 1_000_000.0),
        "bar" | "bars" => Ok(value * 100_000.0),
        "atm" | "atmosphere" | "atmospheres" => Ok(value * 101_325.0),
        "psi" => Ok(value * 6894.76),
        "torr" => Ok(value * 133.322),
        "mmhg" => Ok(value * 133.322),
        _ => Err(format!("Unknown pressure unit: {}", unit)),
    }
}

fn from_pascals(value: f64, unit: &str) -> Result<f64, String> {
    match unit.to_lowercase().as_str() {
        "pa" | "pascal" | "pascals" => Ok(value),
        "kpa" | "kilopascal" | "kilopascals" => Ok(value / 1000.0),
        "mpa" | "megapascal" | "megapascals" => Ok(value / 1_000_000.0),
        "bar" | "bars" => Ok(value / 100_000.0),
        "atm" | "atmosphere" | "atmospheres" => Ok(value / 101_325.0),
        "psi" => Ok(value / 6894.76),
        "torr" => Ok(value / 133.322),
        "mmhg" => Ok(value / 133.322),
        _ => Err(format!("Unknown pressure unit: {}", unit)),
    }
}

fn to_radians(value: f64, unit: &str) -> Result<f64, String> {
    match unit.to_lowercase().as_str() {
        "rad" | "radian" | "radians" => Ok(value),
        "deg" | "degree" | "degrees" => Ok(value.to_radians()),
        "grad" | "gradian" | "gradians" => Ok(value * std::f64::consts::PI / 200.0),
        "turn" | "turns" | "rev" | "revolution" | "revolutions" => {
            Ok(value * 2.0 * std::f64::consts::PI)
        }
        _ => Err(format!("Unknown angle unit: {}", unit)),
    }
}

fn from_radians(value: f64, unit: &str) -> Result<f64, String> {
    match unit.to_lowercase().as_str() {
        "rad" | "radian" | "radians" => Ok(value),
        "deg" | "degree" | "degrees" => Ok(value.to_degrees()),
        "grad" | "gradian" | "gradians" => Ok(value * 200.0 / std::f64::consts::PI),
        "turn" | "turns" | "rev" | "revolution" | "revolutions" => {
            Ok(value / (2.0 * std::f64::consts::PI))
        }
        _ => Err(format!("Unknown angle unit: {}", unit)),
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_length_conversion() {
        let input = ConversionInput {
            converter_type: ConverterType::Length,
            value: 1.0,
            from_unit: "m".to_string(),
            to_unit: "cm".to_string(),
        };
        let result = convert(&input).unwrap();
        assert!((result.result - 100.0).abs() < 0.001);
    }

    #[test]
    fn test_temperature_conversion() {
        let input = ConversionInput {
            converter_type: ConverterType::Temperature,
            value: 0.0,
            from_unit: "c".to_string(),
            to_unit: "f".to_string(),
        };
        let result = convert(&input).unwrap();
        assert!((result.result - 32.0).abs() < 0.001);
    }
}
