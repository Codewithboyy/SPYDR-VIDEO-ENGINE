from pathlib import Path
import subprocess
import sys

PROJECT = Path.home() / "SPYDR-VIDEO-ENGINE"

def run(command, check=True):
    return subprocess.run(
        command,
        cwd=PROJECT,
        text=True,
        check=check
    )

def ask(prompt):
    return input(prompt).strip()

if not PROJECT.is_dir():
    sys.exit(f"Project folder not found: {PROJECT}")

print("\n=== SPYDR VIDEO ENGINE | GITHUB UPLOAD ===")

# Check Git
try:
    run(["git", "--version"])
except (FileNotFoundError, subprocess.CalledProcessError):
    sys.exit("Git is not installed.")

# Update .gitignore without deleting existing rules
gitignore = PROJECT / ".gitignore"
rules = [
    "node_modules/",
    ".env",
    ".env.*",
    "!.env.example",
    "*.log",
    "*.backup-*",
    ".DS_Store"
]

existing = gitignore.read_text().splitlines() if gitignore.exists() else []

with gitignore.open("a") as file:
    for rule in rules:
        if rule not in existing:
            file.write(rule + "\n")

# Initialize Git
if not (PROJECT / ".git").exists():
    run(["git", "init"])

run(["git", "branch", "-M", "main"])

# Get repository URL
repo_url = ask("\nEnter GitHub repository URL: ")

if not repo_url.startswith(("https://github.com/", "git@github.com:")):
    sys.exit("Invalid GitHub repository URL.")

# Configure remote
result = subprocess.run(
    ["git", "remote", "get-url", "origin"],
    cwd=PROJECT,
    capture_output=True,
    text=True
)

if result.returncode == 0:
    print(f"\nExisting origin: {result.stdout.strip()}")
    replace = ask("Replace existing origin? (yes/no): ").lower()

    if replace != "yes":
        sys.exit("Upload cancelled.")

    run(["git", "remote", "set-url", "origin", repo_url])
else:
    run(["git", "remote", "add", "origin", repo_url])

# Stage project files
run(["git", "add", "-A"])

print("\n=== FILES READY TO UPLOAD ===")
run(["git", "status", "--short"])

print("\nCheck the staged files for passwords, API keys and secrets.")
if ask("Continue with commit and upload? (yes/no): ").lower() != "yes":
    sys.exit("Upload cancelled. Staged changes are preserved.")

# Commit
changes = subprocess.run(
    ["git", "diff", "--cached", "--quiet"],
    cwd=PROJECT
)

if changes.returncode == 1:
    run(["git", "commit", "-m", "SPYDR Video Engine source upload"])
elif changes.returncode != 0:
    sys.exit("Could not check staged changes.")

# Push
print("\n=== UPLOADING TO GITHUB ===")
run(["git", "push", "-u", "origin", "main"])

print("\n=== UPLOAD COMPLETE ===")
run(["git", "remote", "-v"])
run(["git", "log", "-1", "--oneline"])
