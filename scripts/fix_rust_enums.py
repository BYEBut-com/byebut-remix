#!/usr/bin/env python3
"""Fix Rust enum issues in generated knowledge modules:
1. Remove duplicate variant names within each enum (keep first occurrence)
2. Sanitize invalid Rust identifiers (DALL-E -> DallE, A/BTesting -> ABTesting)
"""
import os
import re
import glob

SRC_DIR = r"C:\Users\byebu\Desktop\ByeBut Remix\rust-autonomous-sidecar\src"
SKIP = {"lib.rs", "main.rs"}

VALID_IDENT = re.compile(r"^[A-Za-z_][A-Za-z0-9_]*$")


def sanitize(name: str) -> str:
    """Convert an invalid Rust ident to a valid PascalCase ident."""
    parts = re.split(r"[^A-Za-z0-9]+", name)
    parts = [p for p in parts if p]
    if not parts:
        return "Variant"
    out = "".join(p[:1].upper() + p[1:] for p in parts)
    if not out[0].isalpha() and out[0] != "_":
        out = "V" + out
    return out


def process_enum_block(lines, start_idx):
    """Process an enum block starting at line index of 'pub enum ... {'.
    Returns (new_lines_for_block, end_idx_exclusive, renames_dict)."""
    i = start_idx
    header = []
    while i < len(lines) and "{" not in lines[i]:
        header.append(lines[i])
        i += 1
    if i >= len(lines):
        return None, start_idx, {}
    header.append(lines[i])
    i += 1

    body = []
    seen = set()
    renames = {}
    used = set()

    while i < len(lines):
        line = lines[i]
        stripped = line.strip()
        if stripped == "}" or stripped.startswith("}"):
            break
        m = re.match(r"^(\s*)(#\[[^\]]*\]\s*)?([A-Za-z0-9_./\- ]+?)\s*(=[^,]*)?(\([^)]*\))?\s*,?\s*$", line)
        if m and not stripped.startswith("//") and not stripped.startswith("///"):
            indent = m.group(1)
            attrs = m.group(2) or ""
            raw_name = m.group(3).strip()
            suffix = (m.group(4) or "") + (m.group(5) or "")
            comma = "," if line.rstrip().endswith(",") else ""
            if raw_name and raw_name not in ("{",):
                if VALID_IDENT.match(raw_name):
                    name = raw_name
                else:
                    name = sanitize(raw_name)
                    base = name
                    n = 2
                    while name in used or name in seen:
                        name = f"{base}{n}"
                        n += 1
                    renames[raw_name] = name
                if name in seen:
                    i += 1
                    continue
                seen.add(name)
                used.add(name)
                body.append(f"{indent}{attrs}{name}{suffix}{comma}")
                i += 1
                continue
        body.append(line)
        i += 1

    if i < len(lines):
        body.append(lines[i])
        i += 1

    return header + body, i, renames


def main():
    files = [f for f in glob.glob(os.path.join(SRC_DIR, "*.rs"))
             if os.path.basename(f) not in SKIP]
    total_renames = 0

    for path in files:
        with open(path, "r", encoding="utf-8") as f:
            content = f.read()
        lines = content.split("\n")

        out_lines = []
        all_renames = {}
        i = 0
        changed = False
        while i < len(lines):
            line = lines[i]
            if re.match(r"^\s*(pub\s+)?enum\s+\w+", line):
                result = process_enum_block(lines, i)
                if result[0] is not None:
                    new_block, end_i, renames = result
                    if new_block != lines[i:end_i]:
                        changed = True
                    out_lines.extend(new_block)
                    all_renames.update(renames)
                    i = end_i
                    continue
            out_lines.append(line)
            i += 1

        if not changed and not all_renames:
            continue

        new_content = "\n".join(out_lines)

        for old, new in all_renames.items():
            new_content = new_content.replace(old, new)
            total_renames += 1

        if new_content != content:
            with open(path, "w", encoding="utf-8", newline="") as f:
                f.write(new_content)
            print(f"FIXED {os.path.basename(path)} ({len(all_renames)} renames)")

    print(f"Done. {total_renames} identifier renames applied.")


if __name__ == "__main__":
    main()
