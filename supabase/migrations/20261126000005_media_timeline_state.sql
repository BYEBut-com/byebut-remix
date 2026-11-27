-- Video Studio Fase 2: estado del timeline persistido en el proyecto.
-- El editor multi-track serializa TimelineState (tracks/clips/playhead/zoom)
-- como JSONB para guardar/cargar proyectos sin tabla nueva.

alter table public.media_projects
  add column if not exists timeline_state jsonb;

comment on column public.media_projects.timeline_state is
  'TimelineState serializado del editor multi-track (Video Studio Fase 2). Null = proyecto sin timeline editado.';
