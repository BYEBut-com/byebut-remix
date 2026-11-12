//! Keyword → CPC/IPC classification table.
//!
//! Maps technical keywords found in invariants to Cooperative Patent
//! Classification codes so the draft can declare the right classes and the
//! prior-art engine can restrict comparisons to the same classes.

/// (keyword substring, CPC/IPC code) pairs. First match wins per keyword;
/// a keyword may appear in multiple rows.
const KEYWORD_CPC: &[(&str, &str)] = &[
    // Software / computing
    ("predict", "G06N 20/00"),
    ("machine_learn", "G06N 20/00"),
    ("neural", "G06N 3/00"),
    ("inference", "G06N 20/00"),
    ("model", "G06N 20/00"),
    ("classif", "G06K 9/62"),
    ("cluster", "G06F 18/23"),
    ("search", "G06F 16/30"),
    ("index", "G06F 16/22"),
    ("retriev", "G06F 16/30"),
    ("cache", "G06F 12/08"),
    ("compress", "H03M 7/30"),
    ("encrypt", "H04L 9/14"),
    ("decrypt", "H04L 9/14"),
    ("cipher", "H04L 9/14"),
    ("sign", "H04L 9/32"),
    ("hash", "H04L 9/32"),
    ("merkle", "H04L 9/32"),
    ("timestamp", "G06Q 50/18"),
    ("ledger", "G06Q 20/00"),
    ("blockchain", "H04L 9/00"),
    ("consensus", "H04L 9/00"),
    ("token", "G06Q 20/00"),
    ("payment", "G06Q 20/40"),
    ("billing", "G06Q 20/40"),
    ("recommend", "G06F 16/953"),
    ("rank", "G06F 16/953"),
    ("anomal", "G06F 18/2433"),
    ("detect", "G06F 21/55"),
    ("secur", "G06F 21/60"),
    ("auth", "H04L 9/32"),
    ("orchestrat", "G06F 9/50"),
    ("schedul", "G06F 9/50"),
    ("distribut", "G06F 9/50"),
    ("parallel", "G06F 9/38"),
    ("async", "G06F 9/46"),
    ("stream", "H04L 67/00"),
    ("websocket", "H04L 67/00"),
    ("api", "G06F 9/54"),
    ("rpc", "G06F 9/54"),
    ("proxy", "H04L 67/02"),
    ("cache_layer", "G06F 12/08"),
    ("queue", "G06F 16/245"),
    ("event", "G06F 16/245"),
    ("log", "G06F 11/34"),
    ("monitor", "G06F 11/30"),
    ("metric", "G06F 11/30"),
    ("health", "G06F 11/30"),
    ("recover", "G06F 11/14"),
    ("backup", "G06F 11/14"),
    ("migrat", "G06F 16/21"),
    ("version", "G06F 8/71"),
    ("test", "G06F 11/36"),
    ("lint", "G06F 8/70"),
    ("pars", "G06F 8/70"),
    ("generat", "G06F 8/30"),
    ("synthesi", "G06F 8/30"),
    ("render", "G06T 15/00"),
    ("image", "G06T 9/00"),
    ("video", "H04N 7/18"),
    ("audio", "G10L 19/00"),
    ("game", "A63F 13/00"),
    ("simulat", "G06F 30/20"),
    ("optim", "G06F 17/11"),
    ("heurist", "G06N 5/04"),
    ("swarm", "G06N 20/00"),
    ("agent", "G06N 20/00"),
    ("autonom", "G06F 9/00"),
    ("self_heal", "G06F 11/07"),
    ("failover", "G06F 11/20"),
    ("load_balanc", "H04L 67/10"),
];

/// Classify a set of keywords into a sorted, deduplicated set of CPC codes.
pub fn classify_keywords<'a, I>(keywords: I) -> Vec<String>
where
    I: IntoIterator<Item = &'a str>,
{
    let mut codes = Vec::new();
    for kw in keywords {
        let kw_l = kw.to_lowercase();
        for (needle, code) in KEYWORD_CPC {
            if kw_l.contains(needle) {
                let c = code.to_string();
                if !codes.contains(&c) {
                    codes.push(c);
                }
            }
        }
    }
    codes.sort();
    codes
}

/// Collect all keywords from invariants' keyword lists and classify.
pub fn classify_invariants(
    invariants: &[crate::extractor::invariants::Invariant],
) -> Vec<String> {
    let all: Vec<&str> = invariants
        .iter()
        .flat_map(|i| i.keywords.iter().map(String::as_str))
        .collect();
    classify_keywords(all)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn classifies_common_keywords() {
        let codes = classify_keywords(["encrypt_payload", "merkle_tree", "predict_next"]);
        assert!(codes.iter().any(|c| c == "H04L 9/14"));
        assert!(codes.iter().any(|c| c == "H04L 9/32"));
        assert!(codes.iter().any(|c| c == "G06N 20/00"));
    }
}
