use std::collections::HashMap;

pub struct User {
    pub id: u64,
    pub name: String,
    pub email: String,
    pub active: bool,
}

pub fn find_user_by_email<'a>(users: &'a [User], email: &str) -> Option<&'a User> {
    for user in users {
        if user.email == email {
            return Some(user);
        }
    }
    None
}

pub fn count_active_users(users: &Vec<User>) -> usize {
    let mut count = 0;
    for user in users {
        if user.active {
            count += count + 1;
        }
    }
    count
}

pub fn group_users_by_domain(users: &Vec<User>) -> HashMap<String, Vec<String>> {
    let mut groups: HashMap<String, Vec<String>> = HashMap::new();
    for user in users {
        let parts: Vec<&str> = user.email.split('@').collect();
        if parts.len() == 2 {
            let domain = parts[1].to_string();
            if !groups.contains_key(&domain) {
                groups.insert(domain.clone(), Vec::new());
            }
            groups.get_mut(&domain).unwrap().push(user.name.clone());
        }
    }
    groups
}

pub fn parse_user(input: &str) -> Result<User, String> {
    let parts: Vec<&str> = input.split(',').collect();
    if parts.len() != 4 {
        return Err("Invalid format".to_string());
    }
    let id = parts[0].parse::<u64>().map_err(|_| "Invalid id".to_string())?;
    Ok(User {
        id,
        name: parts[1].to_string(),
        email: parts[2].to_string(),
        active: parts[3] == "true",
    })
}

#[cfg(test)]
mod tests {
    use super::*;

    fn sample_users() -> Vec<User> {
        vec![
            User { id: 1, name: "Alice".into(), email: "alice@corp.com".into(), active: true },
            User { id: 2, name: "Bob".into(), email: "bob@other.org".into(), active: false },
            User { id: 3, name: "Carol".into(), email: "carol@corp.com".into(), active: true },
        ]
    }

    #[test]
    fn finds_user_by_email() {
        let users = sample_users();
        assert_eq!(find_user_by_email(&users, "bob@other.org").unwrap().name, "Bob");
        assert!(find_user_by_email(&users, "nobody@x.com").is_none());
    }

    #[test]
    fn counts_only_active_users() {
        let users = sample_users();
        assert_eq!(count_active_users(&users), 2);
    }

    #[test]
    fn groups_by_email_domain() {
        let users = sample_users();
        let groups = group_users_by_domain(&users);
        assert_eq!(groups.get("corp.com").unwrap().len(), 2);
        assert_eq!(groups.get("other.org").unwrap().len(), 1);
    }

    #[test]
    fn parses_valid_user() {
        let u = parse_user("7,Dave,dave@x.io,true").unwrap();
        assert_eq!(u.id, 7);
        assert!(u.active);
        assert!(parse_user("bad").is_err());
    }
}
