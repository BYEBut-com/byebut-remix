//! Agent CLI - Command-line interface for direct agent interaction
//!
//! This system implements:
//! - Interactive CLI for agent commands
//! - Command history and completion
//! - Colored output and formatting
//! - Help system
//! - Interactive mode

use crate::agent_interface::AgentCommandProcessor;
use crate::error::Result;
use std::io::{self, Write};

/// Agent CLI
pub struct AgentCLI {
    command_processor: AgentCommandProcessor,
    running: bool,
}

impl AgentCLI {
    pub fn new() -> Self {
        Self {
            command_processor: AgentCommandProcessor::new(),
            running: false,
        }
    }

    /// Start interactive CLI
    pub async fn run_interactive(&mut self) -> Result<()> {
        self.running = true;

        println!("🤖 Rust Autonomous Agent - Interactive Mode");
        println!("Type 'help' for available commands, 'exit' to quit");
        println!();

        while self.running {
            print!("agent> ");
            io::stdout().flush()?;

            let mut input = String::new();
            io::stdin().read_line(&mut input)?;

            let input = input.trim();

            if input.is_empty() {
                continue;
            }

            if let Err(e) = self.process_input(input).await {
                println!("❌ Error: {}", e);
            }
        }

        println!("👋 Goodbye!");
        Ok(())
    }

    /// Process user input
    async fn process_input(&mut self, input: &str) -> Result<()> {
        match input {
            "exit" | "quit" | "q" => {
                self.running = false;
            }
            "help" | "h" => {
                self.print_help();
            }
            input => {
                let mut command = self.command_processor.parse_command(input)?;
                let mut response = self
                    .command_processor
                    .process_command(command.clone())
                    .await?;
                if response.requires_approval {
                    print!("Approve this command and allow its changes? [y/N]: ");
                    io::stdout().flush()?;

                    let mut answer = String::new();
                    io::stdin().read_line(&mut answer)?;
                    if matches!(answer.trim().to_ascii_lowercase().as_str(), "y" | "yes") {
                        command.approval_granted = true;
                        response = self.command_processor.process_command(command).await?;
                    }
                }
                self.print_response(&response);
            }
        }
        Ok(())
    }

    /// Print command response
    fn print_response(&self, response: &crate::agent_interface::agent_commands::CommandResponse) {
        if response.success {
            println!("✅ {}", response.message);
        } else {
            println!("❌ {}", response.message);
        }

        if response.requires_approval {
            println!("⚠️  This command requires approval");
        }

        if response.auto_executed {
            println!(
                "🚀 Auto-executed with confidence: {:.2}",
                response.confidence
            );
        } else {
            println!("📊 Confidence: {:.2}", response.confidence);
        }

        println!("⏱️  Execution time: {}ms", response.execution_time_ms);

        if let Some(data) = &response.data {
            println!("📦 Data:");
            println!("{}", serde_json::to_string_pretty(data).unwrap_or_default());
        }

        println!();
    }

    /// Print help information
    fn print_help(&self) {
        println!("📖 Available Commands:");
        println!();
        println!("🔍 Code Analysis & Evolution:");
        println!("  analyze <file>              - Analyze code quality");
        println!("  improve <file>              - Improve code automatically");
        println!("  fix <file>                  - Detect and fix bugs");
        println!("  generate --desc <desc>       - Generate code from description");
        println!("  refactor <file>             - Suggest refactorings");
        println!("  optimize <file>             - Optimize performance");
        println!("  security <file>             - Scan for security vulnerabilities");
        println!();
        println!("🧠 Autonomous Capabilities:");
        println!("  decide --desc <desc>         - Make autonomous decision");
        println!("  question <logic>             - Question and validate logic");
        println!("  behavior <subject> --ctx <c> - Analyze behavior patterns");
        println!();
        println!("📊 Information:");
        println!("  status                      - Get agent status");
        println!("  capabilities                - List agent capabilities");
        println!("  history                      - View command history");
        println!("  insights                    - Get learning insights");
        println!();
        println!("⚙️  Configuration:");
        println!("  threshold <value>           - Set auto-execute threshold");
        println!("  mode <mode>                 - Set agent mode");
        println!("  enable <feature>             - Enable a feature");
        println!("  disable <feature>            - Disable a feature");
        println!();
        println!("🎮 Evolution Control:");
        println!("  start                       - Start code evolution");
        println!("  stop                        - Stop code evolution");
        println!("  pause                       - Pause code evolution");
        println!("  rollback <id>               - Rollback execution");
        println!();
        println!("🚪 System:");
        println!("  exit / quit / q             - Exit CLI");
        println!("  help / h                    - Show this help");
        println!();
    }

    /// Execute single command (non-interactive)
    pub async fn execute_command(
        &mut self,
        input: &str,
    ) -> Result<crate::agent_interface::agent_commands::CommandResponse> {
        let command = self.command_processor.parse_command(input)?;
        let response = self.command_processor.process_command(command).await?;
        Ok(response)
    }
}

impl Default for AgentCLI {
    fn default() -> Self {
        Self::new()
    }
}
