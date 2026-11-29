-- Fix: device_commands_command_check no incluía los comandos parentales
-- ('pause', 'resume', 'set_curfew') que encolan las rutas
-- POST /api/child-devices/:id/pause|resume (server/routes/childDevices.ts)
-- y tipos DeviceCommandType (server/types/deviceAgent.ts).
--
-- En prod el CHECK solo permitía comandos de gestión remota:
--   ('reboot','shutdown','lock','unlock','screenshot','restart_agent',
--    'update_config','custom')
-- → todo pause/resume devolvía 500 (error 23514) aunque el UPDATE de
-- enforcement_status sí se aplicaba antes del enqueue fallido.
--
-- Este ALTER solo AMPLÍA el conjunto permitido (no remueve valores), así que
-- es seguro aplicar sobre la constraint vigente.

alter table public.device_commands
  drop constraint if exists device_commands_command_check;

alter table public.device_commands
  add constraint device_commands_command_check
  check (command = any (array[
    'reboot',
    'shutdown',
    'lock',
    'unlock',
    'screenshot',
    'restart_agent',
    'update_config',
    'custom',
    'pause',
    'resume',
    'set_curfew'
  ]));
