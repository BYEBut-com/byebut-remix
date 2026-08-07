fn process_data(data: Vec<String>) -> Vec<String> {
    data.into_iter().filter(|item| item.len() > 5).collect()
}

fn calculate_total(items: Vec<i32>) -> i32 {
    items.into_iter().sum()
}