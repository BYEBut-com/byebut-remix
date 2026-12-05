use std::collections::BTreeMap;
use std::fmt;

#[derive(Clone, Debug, PartialEq)]
pub enum Val {
    Null,
    Bool(bool),
    Int(i64),
    Num(f64),
    Str(String),
    Arr(Vec<Val>),
    Obj(BTreeMap<String, Val>),
}

impl Val {
    pub fn obj() -> Self {
        Val::Obj(BTreeMap::new())
    }

    pub fn put(&mut self, k: &str, v: Val) {
        if let Val::Obj(m) = self {
            m.insert(k.to_string(), v);
        }
    }

    pub fn get(&self, k: &str) -> Option<&Val> {
        match self {
            Val::Obj(m) => m.get(k),
            _ => None,
        }
    }

    pub fn as_str(&self) -> Option<&str> {
        match self {
            Val::Str(s) => Some(s),
            _ => None,
        }
    }

    pub fn as_int(&self) -> Option<i64> {
        match self {
            Val::Int(i) => Some(*i),
            Val::Num(n) => Some(*n as i64),
            _ => None,
        }
    }

    pub fn as_bool(&self) -> Option<bool> {
        match self {
            Val::Bool(b) => Some(*b),
            _ => None,
        }
    }

    pub fn as_f64(&self) -> Option<f64> {
        match self {
            Val::Num(n) => Some(*n),
            Val::Int(i) => Some(*i as f64),
            _ => None,
        }
    }

    pub fn as_arr(&self) -> Option<&[Val]> {
        match self {
            Val::Arr(a) => Some(a),
            _ => None,
        }
    }

    pub fn str_vec(&self) -> Vec<String> {
        match self {
            Val::Arr(a) => a
                .iter()
                .filter_map(|v| v.as_str().map(|s| s.to_string()))
                .collect(),
            Val::Str(s) => vec![s.clone()],
            _ => vec![],
        }
    }
}

impl From<String> for Val {
    fn from(s: String) -> Self {
        Val::Str(s)
    }
}
impl From<&str> for Val {
    fn from(s: &str) -> Self {
        Val::Str(s.to_string())
    }
}
impl From<bool> for Val {
    fn from(b: bool) -> Self {
        Val::Bool(b)
    }
}
impl From<i64> for Val {
    fn from(i: i64) -> Self {
        Val::Int(i)
    }
}
impl From<u8> for Val {
    fn from(i: u8) -> Self {
        Val::Int(i as i64)
    }
}
impl From<usize> for Val {
    fn from(i: usize) -> Self {
        Val::Int(i as i64)
    }
}
impl From<f64> for Val {
    fn from(n: f64) -> Self {
        Val::Num(n)
    }
}
impl From<Vec<Val>> for Val {
    fn from(a: Vec<Val>) -> Self {
        Val::Arr(a)
    }
}
impl From<Vec<String>> for Val {
    fn from(a: Vec<String>) -> Self {
        Val::Arr(a.into_iter().map(Val::Str).collect())
    }
}

pub fn opt_str(v: Option<String>) -> Val {
    match v {
        Some(s) => Val::Str(s),
        None => Val::Null,
    }
}

pub fn strings(xs: &[String]) -> Val {
    Val::Arr(xs.iter().cloned().map(Val::Str).collect())
}

impl fmt::Display for Val {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        write!(f, "{}", to_json(self))
    }
}

pub fn to_json(v: &Val) -> String {
    to_json_pretty(v, 0, false)
}

pub fn to_json_pretty(v: &Val, indent: usize, pretty: bool) -> String {
    match v {
        Val::Null => "null".into(),
        Val::Bool(b) => {
            if *b {
                "true".into()
            } else {
                "false".into()
            }
        }
        Val::Int(i) => i.to_string(),
        Val::Num(n) => {
            if n.fract() == 0.0 && n.is_finite() {
                format!("{n:.1}")
            } else {
                n.to_string()
            }
        }
        Val::Str(s) => format!("\"{}\"", escape(s)),
        Val::Arr(a) => {
            if a.is_empty() {
                return "[]".into();
            }
            if !pretty {
                let inner: Vec<String> = a.iter().map(|x| to_json_pretty(x, 0, false)).collect();
                return format!("[{}]", inner.join(","));
            }
            let pad = "  ".repeat(indent + 1);
            let end = "  ".repeat(indent);
            let inner: Vec<String> = a
                .iter()
                .map(|x| format!("{pad}{}", to_json_pretty(x, indent + 1, true)))
                .collect();
            format!("[\n{}\n{end}]", inner.join(",\n"))
        }
        Val::Obj(m) => {
            if m.is_empty() {
                return "{}".into();
            }
            if !pretty {
                let inner: Vec<String> = m
                    .iter()
                    .map(|(k, val)| format!("\"{}\":{}", escape(k), to_json_pretty(val, 0, false)))
                    .collect();
                return format!("{{{}}}", inner.join(","));
            }
            let pad = "  ".repeat(indent + 1);
            let end = "  ".repeat(indent);
            let inner: Vec<String> = m
                .iter()
                .map(|(k, val)| {
                    format!(
                        "{pad}\"{}\": {}",
                        escape(k),
                        to_json_pretty(val, indent + 1, true)
                    )
                })
                .collect();
            format!("{{\n{}\n{end}}}", inner.join(",\n"))
        }
    }
}

fn escape(s: &str) -> String {
    let mut o = String::new();
    for c in s.chars() {
        match c {
            '"' => o.push_str("\\\""),
            '\\' => o.push_str("\\\\"),
            '\n' => o.push_str("\\n"),
            '\r' => o.push_str("\\r"),
            '\t' => o.push_str("\\t"),
            c if c.is_control() => o.push_str(&format!("\\u{:04x}", c as u32)),
            c => o.push(c),
        }
    }
    o
}

pub fn parse_json(s: &str) -> crate::Result<Val> {
    let mut p = Parser {
        s: s.chars().collect(),
        i: 0,
    };
    p.skip();
    let v = p.val()?;
    p.skip();
    Ok(v)
}

struct Parser {
    s: Vec<char>,
    i: usize,
}

impl Parser {
    fn peek(&self) -> Option<char> {
        self.s.get(self.i).copied()
    }
    fn bump(&mut self) -> Option<char> {
        let c = self.peek()?;
        self.i += 1;
        Some(c)
    }
    fn skip(&mut self) {
        while matches!(self.peek(), Some(' ' | '\n' | '\r' | '\t')) {
            self.i += 1;
        }
    }
    fn val(&mut self) -> crate::Result<Val> {
        self.skip();
        match self.peek() {
            Some('n') => self.lit("null", Val::Null),
            Some('t') => self.lit("true", Val::Bool(true)),
            Some('f') => self.lit("false", Val::Bool(false)),
            Some('"') => Ok(Val::Str(self.string()?)),
            Some('[') => self.arr(),
            Some('{') => self.obj(),
            Some('-') | Some('0'..='9') => self.num(),
            other => Err(format!("unexpected {other:?} at {}", self.i).into()),
        }
    }
    fn lit(&mut self, w: &str, v: Val) -> crate::Result<Val> {
        for c in w.chars() {
            if self.bump() != Some(c) {
                return Err(format!("expected {w}").into());
            }
        }
        Ok(v)
    }
    fn string(&mut self) -> crate::Result<String> {
        if self.bump() != Some('"') {
            return Err("expected string".into());
        }
        let mut o = String::new();
        loop {
            match self.bump() {
                None => return Err("unterminated string".into()),
                Some('"') => return Ok(o),
                Some('\\') => match self.bump() {
                    Some('"') => o.push('"'),
                    Some('\\') => o.push('\\'),
                    Some('/') => o.push('/'),
                    Some('n') => o.push('\n'),
                    Some('r') => o.push('\r'),
                    Some('t') => o.push('\t'),
                    Some('u') => {
                        let mut h = String::new();
                        for _ in 0..4 {
                            h.push(self.bump().ok_or("bad unicode")?);
                        }
                        let cp = u32::from_str_radix(&h, 16).map_err(|_| "bad unicode")?;
                        o.push(char::from_u32(cp).unwrap_or('\u{FFFD}'));
                    }
                    _ => return Err("bad escape".into()),
                },
                Some(c) => o.push(c),
            }
        }
    }
    fn arr(&mut self) -> crate::Result<Val> {
        self.bump();
        let mut a = Vec::new();
        self.skip();
        if self.peek() == Some(']') {
            self.bump();
            return Ok(Val::Arr(a));
        }
        loop {
            a.push(self.val()?);
            self.skip();
            match self.bump() {
                Some(',') => continue,
                Some(']') => return Ok(Val::Arr(a)),
                _ => return Err("expected , or ]".into()),
            }
        }
    }
    fn obj(&mut self) -> crate::Result<Val> {
        self.bump();
        let mut m = BTreeMap::new();
        self.skip();
        if self.peek() == Some('}') {
            self.bump();
            return Ok(Val::Obj(m));
        }
        loop {
            self.skip();
            let k = self.string()?;
            self.skip();
            if self.bump() != Some(':') {
                return Err("expected :".into());
            }
            m.insert(k, self.val()?);
            self.skip();
            match self.bump() {
                Some(',') => continue,
                Some('}') => return Ok(Val::Obj(m)),
                _ => return Err("expected , or }".into()),
            }
        }
    }
    fn num(&mut self) -> crate::Result<Val> {
        let start = self.i;
        if self.peek() == Some('-') {
            self.i += 1;
        }
        while matches!(self.peek(), Some('0'..='9')) {
            self.i += 1;
        }
        let mut frac = false;
        if self.peek() == Some('.') {
            frac = true;
            self.i += 1;
            while matches!(self.peek(), Some('0'..='9')) {
                self.i += 1;
            }
        }
        if matches!(self.peek(), Some('e' | 'E')) {
            frac = true;
            self.i += 1;
            if matches!(self.peek(), Some('+' | '-')) {
                self.i += 1;
            }
            while matches!(self.peek(), Some('0'..='9')) {
                self.i += 1;
            }
        }
        let raw: String = self.s[start..self.i].iter().collect();
        if frac {
            Ok(raw
                .parse::<f64>()
                .map(Val::Num)
                .map_err(|_| format!("bad number {raw}"))?)
        } else {
            Ok(raw
                .parse::<i64>()
                .map(Val::Int)
                .or_else(|_| raw.parse::<f64>().map(Val::Num))
                .map_err(|_| format!("bad number {raw}"))?)
        }
    }
}
