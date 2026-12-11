//! hidden_command — spawn de procesos CLI sin ventana de consola en Windows.
//!
//! El sidecar corre bajo PM2 con `windowsHide` (sin consola propia). En
//! Windows, un proceso sin consola que spawnea un binario console
//! (cargo, node, cmd, git, npm, ffmpeg…) le asigna una consola NUEVA y
//! visible: es la "ventana negra" que persiste en el escritorio cada vez
//! que un agente corre una herramienta o un runner largo (llama-server,
//! browser-agent --serve).
//! `CREATE_NO_WINDOW` (0x08000000) evita esa asignación — el hijo hereda
//! stdout/stderr por pipes igual.
//!
//! Uso: reemplazar `Command::new(x)` por `hidden_command(x)` y
//! `tokio::process::Command::new(x)` por `hidden_tokio_command(x)`.
//! En no-Windows es idéntico a `Command::new`.

use std::ffi::OsStr;
use std::process::Command;

/// CREATE_NO_WINDOW — no crear ventana de consola para el hijo.
#[cfg(windows)]
const CREATE_NO_WINDOW: u32 = 0x0800_0000;

/// `std::process::Command` oculto en Windows, normal en el resto.
pub fn hidden_command<S: AsRef<OsStr>>(program: S) -> Command {
    let mut cmd = Command::new(program);
    #[cfg(windows)]
    {
        use std::os::windows::process::CommandExt;
        cmd.creation_flags(CREATE_NO_WINDOW);
    }
    cmd
}

/// `tokio::process::Command` oculto en Windows, normal en el resto.
pub fn hidden_tokio_command<S: AsRef<OsStr>>(program: S) -> tokio::process::Command {
    let mut cmd = tokio::process::Command::new(program);
    #[cfg(windows)]
    {
        cmd.creation_flags(CREATE_NO_WINDOW);
    }
    cmd
}
