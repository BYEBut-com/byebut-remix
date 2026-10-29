# Agent CLI - Rust Agent Command Line Interface

🤖 Your intelligent coding companion - analyze, improve, fix, and generate code with AI-powered assistance.

## Quick Install

### Windows (PowerShell)

```powershell
powershell -ExecutionPolicy Bypass -File install-windows.ps1
```

Or download and run:

```powershell
Invoke-WebRequest -Uri https://yourdomain.com/install-windows.ps1 -OutFile install-windows.ps1
powershell -ExecutionPolicy Bypass -File install-windows.ps1
```

### Linux (Ubuntu/Debian)

```bash
curl -fsSL https://yourdomain.com/install.sh | bash
```

Or download and run:

```bash
wget https://yourdomain.com/install-linux.sh
bash install-linux.sh
```

### macOS

```bash
curl -fsSL https://yourdomain.com/install.sh | bash
```

Or download and run:

```bash
curl -fsSL https://yourdomain.com/install-mac.sh -o install-mac.sh
bash install-mac.sh
```

## Build from Source

If you prefer to build from source:

```bash
# Clone the repository
git clone https://github.com/yourusername/rust-agent.git
cd rust-agent/rust-sidecar

# Build the CLI
cargo build --release --bin agent-cli

# The binary will be at target/release/agent-cli
# Copy it to your PATH
cp target/release/agent-cli ~/.local/bin/  # Linux/Mac
# or
copy target\release\agent-cli.exe C:\Users\YourName\.agent-cli\  # Windows
```

## Build for All Platforms

To build binaries for all platforms:

```bash
bash scripts/build.sh
```

This will create binaries in the `downloads/` directory for:

- Linux x86_64
- Linux ARM64
- macOS x86_64 (Intel)
- macOS ARM64 (Apple Silicon)
- Windows x86_64

## Usage

After installation, restart your terminal and run:

```bash
agent-cli help
```

### Available Commands

#### Code Analysis & Improvement

```bash
# Analyze code quality
agent-cli analyze src/main.rs

# Improve code automatically
agent-cli improve src/lib.rs

# Detect and fix bugs
agent-cli fix src/main.rs

# Suggest refactoring
agent-cli refactor src/components.tsx

# Optimize performance
agent-cli optimize src/api.rs

# Scan for security vulnerabilities
agent-cli security src/auth.rs
```

#### Code Generation

```bash
# Generate code from description
agent-cli generate --desc "Create a REST API with Rust and Actix-web"

agent-cli generate --desc "Implement a user authentication system with JWT"
```

#### AI-Powered Features

```bash
# Predict next action and needs
agent-cli predict

# Learn about a specific topic
agent-cli teach ownership
agent-cli teach borrowing
agent-cli teach lifetimes

# Start co-development session
agent-cli collaborate "your code here"

# Get comprehensive insights
agent-cli insights

# Check agent status
agent-cli status
```

## Examples

### Analyzing Code

```bash
$ agent-cli analyze src/main.rs
🔍 Analyzing src/main.rs...
✓ Analysis complete
  Code Quality: 85/100
  Complexity: Medium
  Suggestions: 3
  - Consider extracting function X
  - Add error handling for Y
  - Optimize loop in Z
```

### Improving Code

```bash
$ agent-cli improve src/lib.rs
⚡ Improving src/lib.rs...
✓ Improvements applied
  - Added error handling
  - Optimized performance
  - Improved readability
```

### Generating Code

```bash
$ agent-cli generate --desc "Create a REST API with Rust"
💻 Generating code...
✓ Code generated
  Created: src/api.rs
  Created: src/models.rs
  Created: src/handlers.rs
```

### Getting Insights

```bash
$ agent-cli insights
💡 Comprehensive Insights:
  - Anticipated Need: You might want to add error handling (confidence: 0.85)
    • Add proper error handling (85% benefit)
  - Technology Opportunity: Emerging technology: Rust
    • Evaluate this opportunity (80% benefit)
  - Creative Solution: Lateral thinking approach for workflow improvement
    • Implement time-blocking (30% benefit)
```

## Configuration

Configuration is stored in:

- **Windows**: `%USERPROFILE%\.agent\config.json`
- **Linux/Mac**: `~/.agent/config.json`

Example configuration:

```json
{
  "user_id": "default_user",
  "version": "1.0.0",
  "installed_at": "2024-01-15T10:30:00Z"
}
```

## Uninstall

### Windows

```powershell
# Remove from PATH
# Go to: System Properties > Environment Variables > Path
# Remove: %USERPROFILE%\.agent-cli

# Delete installation directory
Remove-Item -Recurse -Force $env:USERPROFILE\.agent-cli
Remove-Item -Recurse -Force $env:USERPROFILE\.agent
```

### Linux/Mac

```bash
# Remove from shell config
# Edit ~/.bashrc, ~/.zshrc, or ~/.profile
# Remove the line: export PATH="$PATH:$HOME/.agent-cli"

# Delete installation directory
rm -rf ~/.agent-cli
rm -rf ~/.agent
```

## Troubleshooting

### Command not found

After installation, restart your terminal or run:

**Linux/Mac:**

```bash
source ~/.bashrc  # or ~/.zshrc
```

**Windows:**
Restart PowerShell or Command Prompt.

### Permission denied (Linux/Mac)

```bash
chmod +x ~/.agent-cli/agent-cli
```

### Binary download failed

Build from source instead:

```bash
cd rust-sidecar
cargo build --release --bin agent-cli
cp target/release/agent-cli ~/.agent-cli/
```

## Advanced Usage

Interactive Mode

```bash
agent-cli
# Enter interactive mode
agent> analyze src/main.rs
agent> improve src/lib.rs
agent> exit
```

Pipe Code

```bash
cat src/main.rs | agent-cli analyze
```

Output to File

```bash
agent-cli improve src/main.rs > improved.rs
```

## Support

- GitHub Issues: https://github.com/yourusername/rust-agent/issues
- Documentation: https://docs.rust-agent.com
- Discord: https://discord.gg/rust-agent

## License

MIT License - see LICENSE file for details.
