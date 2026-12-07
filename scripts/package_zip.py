#!/usr/bin/env python3
"""Reproducible DUOVOLT_COMPLETE.zip packaging script.
Excludes node_modules, dist, .env, .git, and private credentials.
"""
import os
import zipfile

EXCLUDE_DIRS = {"node_modules", "dist", ".git", "coverage", "__pycache__"}
EXCLUDE_FILES = {".env", ".env.local", ".DS_Store"}


def create_archive(source_dir: str = "DUOVOLT", output_zip: str = "DUOVOLT_COMPLETE.zip") -> int:
    count = 0
    with zipfile.ZipFile(output_zip, "w", zipfile.ZIP_DEFLATED) as zf:
        for root, dirs, files in os.walk(source_dir):
            dirs[:] = sorted(d for d in dirs if d not in EXCLUDE_DIRS)
            for fname in sorted(files):
                if fname in EXCLUDE_FILES or fname.startswith(".env.") and fname != ".env.example":
                    continue
                full_path = os.path.join(root, fname)
                zf.write(full_path, full_path)
                count += 1
    return count


if __name__ == "__main__":
    total = create_archive()
    print(f"Created DUOVOLT_COMPLETE.zip with {total} files.")
