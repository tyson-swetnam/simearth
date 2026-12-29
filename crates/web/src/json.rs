//! Just enough JSON writing for the UI bridge.

pub struct Obj(String);
impl Obj {
    pub fn new() -> Self {
        Obj("{".into())
    }
    fn key(&mut self, k: &str) {
        if self.0.len() > 1 {
            self.0.push(',');
        }
        self.0.push_str(&string(k));
        self.0.push(':');
    }
    pub fn raw(mut self, k: &str, v: impl AsRef<str>) -> Self {
        self.key(k);
        self.0.push_str(v.as_ref());
        self
    }
    pub fn num(self, k: &str, v: impl Into<f64>) -> Self {
        self.raw(k, num(v))
    }
    pub fn str(self, k: &str, v: &str) -> Self {
        self.raw(k, string(v))
    }
    pub fn bool(self, k: &str, v: bool) -> Self {
        self.raw(k, if v { "true" } else { "false" })
    }
    pub fn end(mut self) -> String {
        self.0.push('}');
        self.0
    }
}
pub fn num(v: impl Into<f64>) -> String {
    let v = v.into();
    if v.is_finite() { format!("{v}") } else { "null".into() }
}
pub fn string(s: &str) -> String {
    let mut o = String::with_capacity(s.len() + 2);
    o.push('"');
    for c in s.chars() {
        match c {
            '"' => o.push_str("\\\""),
            '\\' => o.push_str("\\\\"),
            c if (c as u32) < 32 => o.push_str(&format!("\\u{:04x}", c as u32)),
            c => o.push(c),
        }
    }
    o.push('"');
    o
}
pub fn list(items: impl IntoIterator<Item = String>) -> String {
    format!("[{}]", items.into_iter().collect::<Vec<_>>().join(","))
}
