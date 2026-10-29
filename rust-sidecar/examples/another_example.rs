fn process_data(data: Vec<String>) -> Vec<String> {
    data.into_iter().filter(|item| item.len() > 5).collect()
}

fn calculate_total(items: Vec<i32>) -> i32 {
    items.into_iter().sum()
}

fn main() {
    let data = vec!["hello".to_string(), "world".to_string(), "test".to_string()];
    let filtered = process_data(data);
    println!("Filtered: {:?}", filtered);

    let items = vec![1, 2, 3, 4, 5];
    let total = calculate_total(items);
    println!("Total: {}", total);
}
