' Wrapper oculto para disk-guardian — evita la ventana negra de console
' cada vez que corre la tarea programada ByeButDiskGuardian.
Set sh = CreateObject("Wscript.Shell")
sh.CurrentDirectory = "C:\Users\byebu\Desktop\ByeBut Remix"
sh.Run "cmd /c ""C:\Program Files\nodejs\node.exe"" ""C:\Users\byebu\Desktop\ByeBut Remix\scripts\disk-guardian.cjs""", 0, False
