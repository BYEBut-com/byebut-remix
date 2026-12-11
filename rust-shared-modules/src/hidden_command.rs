//! hidden_command — spawn de procesos CLI sin ventana de consola en Windows.
//!
//! Los sidecars que consumen este crate corren sin consola propia (PM2
//! `windowsHide` / dev.mjs oculto). En Windows, un proceso sin consola que
//! spawnea un binario console (cargo, node, git…) le asigna una consola
//! NUEVA y visible. `CREATE_NO_WINDOW` (0x08000000) evita la ventana —
//! el hijo hereda stdout/stderr por pipes igual.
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
