@tool
extends PanelContainer
class_name ByeButPanel
## Panel del editor ByeBut AI — 4 tabs sobre rust-game-dev-sidecar (:8090):
##   Assets    → POST /api/v1/assets/generate       (Sovereign Render/DPG)
##              + GET  /api/v1/assets/manifest      (galería histórica)
##              + POST /api/v1/game-dev/consistency/palette (style anchor)
##   Design    → POST /api/v1/game-dev/design       (GDD via Ollama LLM)
##   Translate → POST /api/v1/game-dev/translate    (C#/C++/GDScript via LLM)
##   History   → GET  /api/v1/game-dev/history[...] (undo mental)
##
## Config por Project Settings (opcional):
##   byebut/sidecar_url   (default "http://127.0.0.1:8090")
##
## El sidecar debe estar corriendo (scripts/setup/start-all-sidecars.ps1
## ya lo levanta en :8090).

const DEFAULT_URL := "http://127.0.0.1:8090"
const ASSET_DIR := "res://byebut_assets"
const DOC_DIR := "res://byebut_docs"
const MAX_LOG := 8000

enum Pending { NONE, ASSET, DESIGN, TRANSLATE, MANIFEST, PALETTE, HISTORY_LIST, HISTORY_GET }

## Preview arrastrable: arrastrar a la escena/viewport crea el nodo
## correspondiente (mismo mecanismo que arrastrar desde el FileSystem dock).
class AssetDragPreview extends TextureRect:
	var drag_files: PackedStringArray = []

	func _get_drag_data(_at_position: Vector2) -> Variant:
		if drag_files.is_empty():
			return null
		var preview := TextureRect.new()
		preview.texture = texture
		preview.custom_minimum_size = Vector2(96, 96)
		preview.expand_mode = TextureRect.EXPAND_IGNORE_SIZE
		preview.stretch_mode = TextureRect.STRETCH_KEEP_ASPECT_CENTERED
		set_drag_preview(preview)
		return {"type": "files", "files": drag_files}


## Item de la galería: thumbnail arrastrable + caption (prompt + carbon).
## `meta` guarda el dict del asset (schema del manifest + path/remote).
class GalleryItem extends VBoxContainer:
	var meta: Dictionary = {}
	var thumb: AssetDragPreview
	var caption: Label

	func _init() -> void:
		custom_minimum_size = Vector2(96, 116)
		size_flags_horizontal = Control.SIZE_SHRINK_CENTER
		thumb = AssetDragPreview.new()
		thumb.name = "Thumb"
		thumb.custom_minimum_size = Vector2(64, 64)
		thumb.expand_mode = TextureRect.EXPAND_IGNORE_SIZE
		thumb.stretch_mode = TextureRect.STRETCH_KEEP_ASPECT_CENTERED
		thumb.size_flags_horizontal = Control.SIZE_SHRINK_CENTER
		thumb.mouse_filter = Control.MOUSE_FILTER_PASS
		add_child(thumb)
		caption = Label.new()
		caption.name = "Caption"
		caption.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
		caption.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
		caption.add_theme_font_size_override("font_size", 10)
		caption.mouse_filter = Control.MOUSE_FILTER_PASS
		add_child(caption)


var _http: HTTPRequest
var _pending := Pending.NONE
var _busy := false
var _status: Label
var _log: TextEdit
var _url_edit: LineEdit

# --- Assets tab ---
var _a_prompt: LineEdit
var _a_format_opt: OptionButton
var _a_quality_opt: OptionButton
var _a_type_opt: OptionButton
var _a_preview: AssetDragPreview
var _a_preview_lbl: Label
var _a_style_anchor: LineEdit
var _a_check_consistency: CheckBox

# --- Galería / manifest / historial ---
var _generated_assets: Array[Dictionary] = []
var _gallery: GridContainer
var _gallery_selected: Dictionary = {}
var _tabs: TabContainer
var _tab_history: Control
var _get_busy := false
var _pending_prompt := ""

# --- History tab ---
var _h_type: OptionButton
var _h_list: ItemList
var _history_entries: Array = []
var _history_detail_type := ""
var _history_dialog: AcceptDialog
var _history_text: TextEdit
var _info_dialog: AcceptDialog
var _info_text: TextEdit

# --- Design tab ---
var _d_prompt: TextEdit
var _d_genre: LineEdit
var _d_platform: OptionButton
var _d_audience: LineEdit
var _d_fast: CheckBox
var _d_out: TextEdit

# --- Translate tab ---
var _t_source: TextEdit
var _t_src_lang: OptionButton
var _t_dst_lang: OptionButton
var _t_context: LineEdit
var _t_fast: CheckBox
var _t_out: TextEdit


func _ready() -> void:
	_build_ui()
	_set_status("Listo — sidecar en %s" % _sidecar_url())


func _sidecar_url() -> String:
	var url := str(ProjectSettings.get_setting("byebut/sidecar_url", DEFAULT_URL))
	return url.trim_suffix("/")


func _current_base() -> String:
	var base := _url_edit.text.strip_edges() if _url_edit else _sidecar_url()
	return base if base != "" else DEFAULT_URL


func _build_ui() -> void:
	var margin := MarginContainer.new()
	for side in ["left", "top", "right", "bottom"]:
		margin.add_theme_constant_override("margin_" + side, 8)
	add_child(margin)

	var root := VBoxContainer.new()
	root.size_flags_vertical = Control.SIZE_EXPAND_FILL
	margin.add_child(root)

	# --- Barra superior: URL + estado ---
	var top := HBoxContainer.new()
	root.add_child(top)

	var lbl_url := Label.new()
	lbl_url.text = "Sidecar:"
	top.add_child(lbl_url)

	_url_edit = LineEdit.new()
	_url_edit.name = "SidecarUrl"
	_url_edit.text = _sidecar_url()
	_url_edit.custom_minimum_size = Vector2(200, 0)
	_url_edit.tooltip_text = "URL del rust-game-dev-sidecar (project setting byebut/sidecar_url)"
	top.add_child(_url_edit)

	_status = Label.new()
	_status.name = "Status"
	_status.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	_status.clip_text = true
	top.add_child(_status)

	# --- Tabs ---
	var tabs := TabContainer.new()
	tabs.name = "Tabs"
	tabs.size_flags_vertical = Control.SIZE_EXPAND_FILL
	root.add_child(tabs)
	_tabs = tabs

	var tab_assets := _build_assets_tab()
	tab_assets.name = "Assets"
	tabs.add_child(tab_assets)

	var tab_design := _build_design_tab()
	tab_design.name = "Design Doc"
	tabs.add_child(tab_design)

	var tab_translate := _build_translate_tab()
	tab_translate.name = "Translate"
	tabs.add_child(tab_translate)

	var tab_history := _build_history_tab()
	tab_history.name = "History"
	tabs.add_child(tab_history)
	_tab_history = tab_history

	_log = TextEdit.new()
	_log.name = "Log"
	_log.editable = false
	_log.wrap_mode = TextEdit.LINE_WRAPPING_BOUNDARY
	_log.custom_minimum_size = Vector2(0, 90)
	root.add_child(_log)

	_http = HTTPRequest.new()
	_http.name = "Http"
	_http.timeout = 600.0 # el LLM local puede tardar minutos en CPU
	_http.request_completed.connect(_on_request_completed)
	add_child(_http)


# ============================================================================
# TAB: ASSETS
# ============================================================================

func _build_assets_tab() -> Control:
	var vbox := VBoxContainer.new()
	vbox.size_flags_vertical = Control.SIZE_EXPAND_FILL

	var params := HBoxContainer.new()
	vbox.add_child(params)

	_a_prompt = LineEdit.new()
	_a_prompt.placeholder_text = "Describe el asset (ej: 'castle tower, stone, game ready')"
	_a_prompt.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	params.add_child(_a_prompt)

	_a_type_opt = _opt(params, ["image", "video"])
	_a_format_opt = _opt(params, ["square", "hd", "portrait", "story", "custom"], 1)
	_a_quality_opt = _opt(params, ["draft", "standard", "cinematic"], 1)

	# Style anchor: prefijo que se inyecta en el prompt (mata el "AI games feel samey")
	var style_row := HBoxContainer.new()
	vbox.add_child(style_row)

	_a_style_anchor = LineEdit.new()
	_a_style_anchor.name = "StyleAnchor"
	_a_style_anchor.placeholder_text = "Estilo (se agrega al prompt) — ej: pixel art, dark fantasy, 16-bit"
	_a_style_anchor.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	style_row.add_child(_a_style_anchor)

	_a_check_consistency = CheckBox.new()
	_a_check_consistency.name = "CheckConsistency"
	_a_check_consistency.text = "Verificar consistencia"
	_a_check_consistency.tooltip_text = "Tras generar, compara la paleta del asset nuevo con el primer asset local de la galería"
	style_row.add_child(_a_check_consistency)

	var btns := HBoxContainer.new()
	vbox.add_child(btns)

	var gen := Button.new()
	gen.text = "⚡ Generar asset"
	gen.pressed.connect(_on_generate_asset)
	btns.add_child(gen)

	var manifest_btn := Button.new()
	manifest_btn.text = "🗂 Cargar manifest"
	manifest_btn.tooltip_text = "GET /api/v1/assets/manifest — puebla la galería con assets históricos del sidecar"
	manifest_btn.pressed.connect(func(): _http_get(Pending.MANIFEST, "/api/v1/assets/manifest"))
	btns.add_child(manifest_btn)

	var hist_btn := Button.new()
	hist_btn.text = "🕘 Historial"
	hist_btn.tooltip_text = "Abre el tab History (undo mental de generaciones)"
	hist_btn.pressed.connect(_show_history_tab)
	btns.add_child(hist_btn)

	var info_btn := Button.new()
	info_btn.text = "ℹ Info"
	info_btn.tooltip_text = "Muestra todos los campos del asset seleccionado en la galería (click secundario en un item también lo abre)"
	info_btn.pressed.connect(_on_info_button)
	btns.add_child(info_btn)

	var open_dir := Button.new()
	open_dir.text = "Abrir carpeta de assets"
	open_dir.pressed.connect(func(): _open_dir(ASSET_DIR))
	btns.add_child(open_dir)

	# Preview arrastrable del último asset generado
	var prev_row := HBoxContainer.new()
	vbox.add_child(prev_row)

	_a_preview = AssetDragPreview.new()
	_a_preview.name = "AssetPreview"
	_a_preview.custom_minimum_size = Vector2(96, 96)
	_a_preview.expand_mode = TextureRect.EXPAND_IGNORE_SIZE
	_a_preview.stretch_mode = TextureRect.STRETCH_KEEP_ASPECT_CENTERED
	_a_preview.size_flags_vertical = Control.SIZE_EXPAND_FILL
	_a_preview.tooltip_text = "Arrastrá a la escena para crear un Sprite2D"
	_a_preview.visible = false
	prev_row.add_child(_a_preview)

	var prev_side := VBoxContainer.new()
	prev_row.add_child(prev_side)
	_a_preview_lbl = Label.new()
	_a_preview_lbl.text = "El último asset aparece acá.\nArrastralo a la escena → crea Sprite2D."
	_a_preview_lbl.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
	prev_side.add_child(_a_preview_lbl)

	# Galería de assets (sesión + manifest histórico)
	var gal_lbl := Label.new()
	gal_lbl.text = "Galería — click: preview grande · click derecho: info · arrastrar: a la escena"
	vbox.add_child(gal_lbl)

	var scroll := ScrollContainer.new()
	scroll.name = "GalleryScroll"
	scroll.custom_minimum_size = Vector2(0, 150)
	scroll.size_flags_vertical = Control.SIZE_EXPAND_FILL
	scroll.horizontal_scroll_mode = ScrollContainer.SCROLL_MODE_DISABLED
	vbox.add_child(scroll)

	_gallery = GridContainer.new()
	_gallery.name = "Gallery"
	_gallery.columns = 4
	_gallery.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	scroll.add_child(_gallery)

	return vbox


func _on_generate_asset() -> void:
	var prompt := _a_prompt.text.strip_edges()
	if prompt.is_empty():
		_set_status("Escribí un prompt primero")
		return
	# Style anchor: prefijo de estilo que se inyecta en el prompt final
	var anchor := _a_style_anchor.text.strip_edges() if _a_style_anchor else ""
	_pending_prompt = prompt if anchor == "" else "%s, %s" % [anchor, prompt]
	_post(
		Pending.ASSET,
		"/api/v1/assets/generate",
		{
			"prompt": _pending_prompt,
			"output_type": _a_type_opt.get_item_text(_a_type_opt.selected).to_lower(),
			"format": _a_format_opt.get_item_text(_a_format_opt.selected).to_lower(),
			"quality": _a_quality_opt.get_item_text(_a_quality_opt.selected).to_lower(),
			"engine": "godot",
		}
	)


# ============================================================================
# TAB: DESIGN DOC
# ============================================================================

func _build_design_tab() -> Control:
	var vbox := VBoxContainer.new()
	vbox.size_flags_vertical = Control.SIZE_EXPAND_FILL

	var m := MarginContainer.new()
	for side in ["left", "top", "right", "bottom"]:
		m.add_theme_constant_override("margin_" + side, 6)
	vbox.add_child(m)

	var cfg := VBoxContainer.new()
	m.add_child(cfg)

	_d_prompt = TextEdit.new()
	_d_prompt.placeholder_text = "Concepto del juego (ej: 'puzzle cooperativo para mobile, 2-4 jugadores')"
	_d_prompt.custom_minimum_size = Vector2(0, 70)
	cfg.add_child(_d_prompt)

	var row1 := HBoxContainer.new()
	cfg.add_child(row1)

	_d_genre = LineEdit.new()
	_d_genre.placeholder_text = "Género (puzzle/rpg/strategy/action/adventure)"
	_d_genre.custom_minimum_size = Vector2(220, 0)
	row1.add_child(_d_genre)

	_d_platform = _opt(row1, ["mobile", "pc", "console", "web", "vr"])
	_d_audience = LineEdit.new()
	_d_audience.placeholder_text = "Audiencia (ej: familias, hardcore)"
	_d_audience.custom_minimum_size = Vector2(180, 0)
	row1.add_child(_d_audience)

	_d_fast = CheckBox.new()
	_d_fast.text = "Fast (modelo chico ~min)"
	_d_fast.tooltip_text = "Sin marcar usa byebut-mistral (más lento, más calidad). Marcado usa qwen2.5:1.5b."
	cfg.add_child(_d_fast)

	var btns := HBoxContainer.new()
	cfg.add_child(btns)

	var gen := Button.new()
	gen.text = "📄 Generar GDD"
	gen.pressed.connect(_on_generate_design)
	btns.add_child(gen)

	var save := Button.new()
	save.text = "Guardar .md"
	save.pressed.connect(func(): _save_text(_d_out.text, DOC_DIR, "gdd"))
	btns.add_child(save)

	var hist_d := Button.new()
	hist_d.text = "🕘 Historial"
	hist_d.tooltip_text = "Abre el tab History — podés restaurar GDDs anteriores"
	hist_d.pressed.connect(_show_history_tab)
	btns.add_child(hist_d)

	var spacer := Control.new()
	spacer.size_flags_vertical = Control.SIZE_EXPAND_FILL
	vbox.add_child(spacer)

	_d_out = TextEdit.new()
	_d_out.editable = true
	_d_out.wrap_mode = TextEdit.LINE_WRAPPING_BOUNDARY
	_d_out.placeholder_text = "El Game Design Document aparece acá…"
	_d_out.size_flags_vertical = Control.SIZE_EXPAND_FILL
	vbox.add_child(_d_out)

	return vbox


func _on_generate_design() -> void:
	var concept := _d_prompt.text.strip_edges()
	if concept.is_empty():
		_set_status("Escribí el concepto del juego")
		return
	var body := {
		"prompt": concept,
		"genre": _d_genre.text.strip_edges() if _d_genre.text.strip_edges() != "" else "indie",
		"platform": _d_platform.get_item_text(_d_platform.selected).to_lower(),
		"target_audience": _d_audience.text.strip_edges() if _d_audience.text.strip_edges() != "" else "general",
		"fast": _d_fast.button_pressed,
	}
	var assets := _asset_context()
	if not assets.is_empty():
		body["asset_context"] = assets
	_post(Pending.DESIGN, "/api/v1/game-dev/design", body)


## Asset-aware prompting: hasta 10 strings con los assets locales de la
## galería, para que el LLM referencie assets que YA existen en disco.
## Formato: "<prompt> (asset_id: <id8>, <path res://>)"
func _asset_context() -> Array:
	var out: Array = []
	for entry in _generated_assets:
		if out.size() >= 10:
			break
		var path := str(entry.get("path", ""))
		if path == "" or not FileAccess.file_exists(path):
			continue
		var aid := str(entry.get("asset_id", ""))
		var prompt := str(entry.get("prompt", "(sin prompt)"))
		out.append("%s (asset_id: %s, %s)" % [prompt, aid.substr(0, 8), path])
	return out


# ============================================================================
# TAB: TRANSLATE
# ============================================================================

func _build_translate_tab() -> Control:
	var vbox := VBoxContainer.new()
	vbox.size_flags_vertical = Control.SIZE_EXPAND_FILL

	var m := MarginContainer.new()
	for side in ["left", "top", "right", "bottom"]:
		m.add_theme_constant_override("margin_" + side, 6)
	vbox.add_child(m)

	var cfg := VBoxContainer.new()
	m.add_child(cfg)

	var row1 := HBoxContainer.new()
	cfg.add_child(row1)

	_t_src_lang = _opt(row1, ["csharp (Unity)", "cpp (Unreal)", "gdscript (Godot)"])
	_t_dst_lang = _opt(row1, ["gdscript (Godot)", "csharp (Unity)", "cpp (Unreal)"])

	var row2 := HBoxContainer.new()
	cfg.add_child(row2)

	_t_context = LineEdit.new()
	_t_context.placeholder_text = "Contexto (ej: 'player movement', 'UI button handler')"
	_t_context.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	row2.add_child(_t_context)

	_t_fast = CheckBox.new()
	_t_fast.text = "Fast"
	_t_fast.tooltip_text = "Marcado usa qwen2.5:1.5b (~s). Sin marcar usa qwen2.5-coder:7b (~30s, mejor calidad)."
	row2.add_child(_t_fast)

	var btns := HBoxContainer.new()
	cfg.add_child(btns)

	var tr := Button.new()
	tr.text = "🔁 Traducir"
	tr.pressed.connect(_on_translate)
	btns.add_child(tr)

	var save := Button.new()
	save.text = "Guardar código"
	save.pressed.connect(func(): _save_text(_t_out.text, DOC_DIR, "gd"))
	btns.add_child(save)

	var hist_t := Button.new()
	hist_t.text = "🕘 Historial"
	hist_t.tooltip_text = "Abre el tab History — podés restaurar traducciones anteriores"
	hist_t.pressed.connect(_show_history_tab)
	btns.add_child(hist_t)

	var hsplit := HSplitContainer.new()
	hsplit.size_flags_vertical = Control.SIZE_EXPAND_FILL
	vbox.add_child(hsplit)

	_t_source = TextEdit.new()
	_t_source.placeholder_text = "Pegá el código fuente acá…"
	_t_source.wrap_mode = TextEdit.LINE_WRAPPING_BOUNDARY
	hsplit.add_child(_t_source)

	_t_out = TextEdit.new()
	_t_out.editable = true
	_t_out.wrap_mode = TextEdit.LINE_WRAPPING_BOUNDARY
	_t_out.placeholder_text = "El código traducido aparece acá…"
	hsplit.add_child(_t_out)

	return vbox


func _on_translate() -> void:
	var code := _t_source.text
	if code.strip_edges().is_empty():
		_set_status("Pegá código fuente primero")
		return
	var ctx := _t_context.text.strip_edges()
	var body := {
		"source_code": code,
		"source_language": _lang_key(_t_src_lang),
		"target_language": _lang_key(_t_dst_lang),
		"context": ctx if ctx != "" else "game code",
		"fast": _t_fast.button_pressed,
	}
	var assets := _asset_context()
	if not assets.is_empty():
		body["asset_context"] = assets
	_post(Pending.TRANSLATE, "/api/v1/game-dev/translate", body)


func _lang_key(opt: OptionButton) -> String:
	var label := opt.get_item_text(opt.selected)
	if label.begins_with("csharp"):
		return "csharp"
	if label.begins_with("cpp"):
		return "cpp"
	return "gdscript"


# ============================================================================
# HTTP + RESPONSE DISPATCH
# ============================================================================

func _opt(parent: Control, items: Array, selected := 0) -> OptionButton:
	var o := OptionButton.new()
	for it in items:
		o.add_item(it)
	o.selected = selected
	parent.add_child(o)
	return o


func _post(pending: Pending, path: String, body: Dictionary) -> void:
	if _busy or _get_busy:
		_set_status("Ya hay un request en curso")
		return
	_pending = pending
	var endpoint := _current_base() + path
	_log_append("→ POST %s\n%s\n" % [endpoint, JSON.stringify(body, "  ").substr(0, MAX_LOG)])
	_set_busy(true)
	var err := _http.request(endpoint, ["Content-Type: application/json"], HTTPClient.METHOD_POST, JSON.stringify(body))
	if err != OK:
		_pending = Pending.NONE
		_set_busy(false)
		_set_status("Error al enviar: %s" % error_string(err))


## GET simple para manifest / history / consistency. No toca el status de
## "Generando…" (eso es solo para ASSET/DESIGN/TRANSLATE vía _post).
func _http_get(pending: Pending, path: String) -> void:
	if _busy or _get_busy:
		_set_status("Ya hay un request en curso — esperá un segundo")
		return
	_pending = pending
	_get_busy = true
	var endpoint := _current_base() + path
	_log_append("→ GET %s\n" % endpoint)
	var err := _http.request(endpoint, PackedStringArray(), HTTPClient.METHOD_GET)
	if err != OK:
		_pending = Pending.NONE
		_get_busy = false
		_set_status("Error al enviar GET: %s" % error_string(err))


func _on_request_completed(
	result: int, response_code: int, _headers: PackedStringArray, body: PackedByteArray
) -> void:
	var pending := _pending
	_pending = Pending.NONE
	_set_busy(false)
	_get_busy = false

	var text := body.get_string_from_utf8()
	_log_append("← HTTP %d\n%s\n" % [response_code, text.substr(0, MAX_LOG)])

	if result != HTTPRequest.RESULT_SUCCESS:
		_set_status("Error de conexión (result %d) — ¿está corriendo el sidecar?" % result)
		return
	if response_code != 200:
		_set_status("HTTP %d — %s" % [response_code, text.substr(0, 200)])
		return

	var parsed: Variant = JSON.parse_string(text)
	if typeof(parsed) != TYPE_DICTIONARY:
		_set_status("Respuesta inválida del sidecar")
		return

	match pending:
		Pending.ASSET:
			_handle_asset_response(parsed)
		Pending.DESIGN:
			_handle_design_response(parsed)
		Pending.TRANSLATE:
			_handle_translate_response(parsed)
		Pending.MANIFEST:
			_handle_manifest_response(parsed)
		Pending.PALETTE:
			_handle_palette_response(parsed)
		Pending.HISTORY_LIST:
			_handle_history_list_response(parsed)
		Pending.HISTORY_GET:
			_handle_history_get_response(parsed)


func _handle_asset_response(resp: Dictionary) -> void:
	var success: bool = resp.get("success", false)
	var asset_id: String = str(resp.get("asset_id", ""))
	var asset_data := resp.get("asset_data")
	var meta: Dictionary = resp.get("metadata", {})

	if not success:
		_set_status("Generación fallida: %s" % str(resp.get("error", "desconocido")))
		return

	var saved := ""
	if asset_data != null and str(asset_data) != "":
		saved = _save_asset(asset_id, str(asset_data))
		if saved != "":
			_show_asset_preview(saved)
		# Style anchor / consistencia: compara el asset nuevo contra el
		# primer asset local de la galería ANTES de agregarlo a ella.
		if _a_check_consistency != null and _a_check_consistency.button_pressed:
			_try_palette_check(str(asset_data))
		_add_to_gallery({
			"path": saved,
			"asset_id": asset_id,
			"prompt": _pending_prompt,
			"carbon_footprint_g": float(meta.get("carbon_footprint_g", 0.0)),
			"generation_time_ms": int(meta.get("generation_time_ms", 0)),
			"remote": false,
		})

	var carbon := float(meta.get("carbon_footprint_g", 0.0))
	var source := str(resp.get("source", "dpg"))
	_set_status(
		"✅ %s — %sx%s — %.1fg CO₂%s%s" % [
			asset_id.substr(0, 8),
			str(meta.get("width", "?")),
			str(meta.get("height", "?")),
			carbon,
			(" → " + saved) if saved != "" else " (sin asset data)",
			(" [" + source + "]") if source != "" else "",
		]
	)


func _handle_design_response(resp: Dictionary) -> void:
	var doc := str(resp.get("game_design_doc", ""))
	if doc.strip_edges().is_empty():
		_set_status("Respuesta vacía: %s" % str(resp.get("error", resp.get("degraded", "?"))))
		return
	_d_out.text = doc
	var src := str(resp.get("source", "?"))
	var deg := str(resp.get("degraded", ""))
	_set_status(
		"✅ GDD listo [%s]%s — revisá y guardá con 'Guardar .md'" % [
			src,
			(" (degraded: " + deg.substr(0, 60) + ")") if deg != "" else "",
		]
	)


func _handle_translate_response(resp: Dictionary) -> void:
	var code := str(resp.get("translated_code", ""))
	if code.strip_edges().is_empty():
		_set_status("Traducción vacía: %s" % str(resp.get("error", "?")))
		return
	_t_out.text = code
	var src := str(resp.get("source", "?"))
	var conf := float(resp.get("confidence", 0.0))
	var deg := str(resp.get("degraded", ""))
	_set_status(
		"✅ Traducido [%s] conf=%.0f%%%s" % [
			src,
			conf * 100.0,
			(" (fallback: " + deg.substr(0, 50) + ")") if deg != "" else "",
		]
	)


# ============================================================================
# GALERÍA DE ASSETS + MANIFEST + CONSISTENCIA
# ============================================================================

func _add_to_gallery(entry: Dictionary) -> void:
	var aid := str(entry.get("asset_id", ""))
	if aid != "" and _find_gallery_entry(aid) >= 0:
		return # ya está (sesión o manifest previo)
	_generated_assets.append(entry)
	_rebuild_gallery()


func _find_gallery_entry(asset_id: String) -> int:
	for i in _generated_assets.size():
		if str(_generated_assets[i].get("asset_id", "")) == asset_id:
			return i
	return -1


func _rebuild_gallery() -> void:
	if _gallery == null:
		return
	for c in _gallery.get_children():
		c.queue_free()
	for entry in _generated_assets:
		_gallery.add_child(_make_gallery_item(entry))


func _make_gallery_item(entry: Dictionary) -> GalleryItem:
	var item := GalleryItem.new()
	item.meta = entry
	var path := str(entry.get("path", ""))
	var has_file := path != "" and FileAccess.file_exists(path)
	var tex: Texture2D = _texture_from_file(path) if has_file else null
	if tex != null:
		item.thumb.texture = tex
	elif has_file and path.get_extension().to_lower() == "pdf":
		_add_placeholder(item.thumb, "PDF")
	else:
		_add_placeholder(item.thumb, "☁")
		item.thumb.tooltip_text = "Generado en otra sesión — no está en res://byebut_assets/"
	if has_file:
		# Cualquier archivo local es arrastrable (type "files" → crea nodo en escena)
		item.thumb.drag_files = PackedStringArray([path])
	var prompt := str(entry.get("prompt", "(sin prompt)"))
	var carbon := float(entry.get("carbon_footprint_g", 0.0))
	var remote_mark := " ☁" if bool(entry.get("remote", false)) else ""
	item.caption.text = "%s\n%.1fg CO₂%s" % [_truncate(prompt, 30), carbon, remote_mark]
	item.caption.tooltip_text = prompt
	item.gui_input.connect(_on_gallery_item_input.bind(item))
	return item


func _add_placeholder(rect: TextureRect, text: String) -> void:
	var lbl := Label.new()
	lbl.text = text
	lbl.set_anchors_preset(Control.PRESET_FULL_RECT)
	lbl.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	lbl.vertical_alignment = VERTICAL_ALIGNMENT_CENTER
	lbl.mouse_filter = Control.MOUSE_FILTER_IGNORE
	rect.add_child(lbl)


func _on_gallery_item_input(event: InputEvent, item: GalleryItem) -> void:
	var mb := event as InputEventMouseButton
	if mb == null or not mb.pressed:
		return
	_gallery_selected = item.meta
	if mb.button_index == MOUSE_BUTTON_LEFT:
		_select_gallery_preview(item)
	elif mb.button_index == MOUSE_BUTTON_RIGHT:
		_show_asset_info(item.meta)
	item.accept_event()


func _select_gallery_preview(item: GalleryItem) -> void:
	var path := str(item.meta.get("path", ""))
	if path == "" or not FileAccess.file_exists(path):
		_set_status("Ese asset no está en disco local (generado en otra sesión)")
		return
	var tex := _texture_from_file(path)
	if tex == null:
		_set_status("No se pudo decodificar %s para preview" % path.get_file())
		return
	_a_preview.texture = tex
	_a_preview.drag_files = PackedStringArray([path])
	_a_preview.visible = true
	_a_preview_lbl.text = "Asset: %s\nArrastralo a la escena → crea Sprite2D." % path.get_file()
	_set_status("Preview: %s" % path.get_file())


func _on_info_button() -> void:
	if _gallery_selected.is_empty():
		_set_status("Seleccioná un asset de la galería primero (click en un thumbnail)")
		return
	_show_asset_info(_gallery_selected)


func _truncate(s: String, n: int) -> String:
	return s if s.length() <= n else s.substr(0, n - 1) + "…"


func _find_local_asset(asset_id: String) -> String:
	var base := "%s/%s" % [ASSET_DIR, asset_id.substr(0, 8)]
	for ext in ["png", "jpg", "jpeg", "webp", "pdf"]:
		var p := "%s.%s" % [base, ext]
		if FileAccess.file_exists(p):
			return p
	return ""


# --- Manifest ---

func _handle_manifest_response(resp: Dictionary) -> void:
	var assets: Array = resp.get("assets", [])
	if assets.is_empty():
		_set_status("Manifest vacío — el sidecar no tiene assets registrados")
		return
	var added := 0
	var local := 0
	for a in assets:
		if typeof(a) != TYPE_DICTIONARY:
			continue
		var aid := str(a.get("asset_id", ""))
		if aid == "" or _find_gallery_entry(aid) >= 0:
			continue
		var path := _find_local_asset(aid)
		# Copia plana de todos los campos del manifest + path/remote
		var e := {"path": path, "remote": path == ""}
		for k in a.keys():
			e[k] = a[k]
		_generated_assets.append(e)
		added += 1
		if path != "":
			local += 1
	_rebuild_gallery()
	var prov := ""
	if added > 0:
		var first: Dictionary = _generated_assets[_generated_assets.size() - added]
		prov = " — último: '%s' (%.1fg, %s)" % [
			_truncate(str(first.get("prompt", "")), 40),
			float(first.get("carbon_footprint_g", 0.0)),
			str(first.get("provider", "?")),
		]
	_set_status("📦 Manifest: %d assets (%d en galería, %d locales)%s" % [assets.size(), added, local, prov])
	_log_append("manifest: total=%d agregados=%d locales=%d\n" % [assets.size(), added, local])


# --- Consistencia de paleta (style anchor) ---

func _try_palette_check(new_b64: String) -> void:
	for entry in _generated_assets:
		var p := str(entry.get("path", ""))
		if p == "" or not FileAccess.file_exists(p):
			continue
		var bytes := FileAccess.get_file_as_bytes(p)
		if bytes.is_empty():
			continue
		_post(Pending.PALETTE, "/api/v1/game-dev/consistency/palette", {
			"image_a_base64": new_b64,
			"image_b_base64": Marshalls.raw_to_base64(bytes),
		})
		return
	_set_status("Consistencia: no hay asset previo local en la galería para comparar")


func _handle_palette_response(resp: Dictionary) -> void:
	var score := float(resp.get("score", -1.0))
	var verdict := str(resp.get("verdict", "?"))
	var icon := "🎨"
	if verdict == "drift":
		icon = "⚠️"
	elif verdict == "consistent":
		icon = "✅"
	_set_status("%s Consistencia de paleta: %s (score %.2f)" % [icon, verdict, score])
	_log_append("palette: verdict=%s score=%.2f\n" % [verdict, score])


# --- History tab ---

func _build_history_tab() -> Control:
	var vbox := VBoxContainer.new()
	vbox.size_flags_vertical = Control.SIZE_EXPAND_FILL

	var bar := HBoxContainer.new()
	vbox.add_child(bar)

	_h_type = _opt(bar, ["all", "asset", "design", "translate"])
	_h_type.item_selected.connect(func(_i: int): _refresh_history())

	var ref := Button.new()
	ref.text = "🔄 Actualizar"
	ref.pressed.connect(_refresh_history)
	bar.add_child(ref)

	var hint := Label.new()
	hint.text = "Click en design/translate → ver y restaurar · asset → info"
	hint.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	hint.clip_text = true
	bar.add_child(hint)

	_h_list = ItemList.new()
	_h_list.name = "HistoryList"
	_h_list.custom_minimum_size = Vector2(0, 200)
	_h_list.size_flags_vertical = Control.SIZE_EXPAND_FILL
	_h_list.item_selected.connect(_on_history_selected)
	vbox.add_child(_h_list)

	# Diálogo de detalle/restauración (design/translate)
	_history_dialog = AcceptDialog.new()
	_history_dialog.name = "HistoryDialog"
	_history_dialog.title = "Entrada del historial"
	_history_dialog.ok_button_text = "Restaurar"
	_history_dialog.min_size = Vector2i(640, 520)
	var dv := VBoxContainer.new()
	dv.size_flags_vertical = Control.SIZE_EXPAND_FILL
	_history_text = TextEdit.new()
	_history_text.editable = false
	_history_text.wrap_mode = TextEdit.LINE_WRAPPING_BOUNDARY
	_history_text.size_flags_vertical = Control.SIZE_EXPAND_FILL
	dv.add_child(_history_text)
	_history_dialog.add_child(dv)
	_history_dialog.confirmed.connect(_on_history_restore)
	add_child(_history_dialog)

	# Diálogo genérico de info (manifest / asset entries)
	_info_dialog = AcceptDialog.new()
	_info_dialog.name = "AssetInfoDialog"
	_info_dialog.title = "Info del asset"
	_info_dialog.ok_button_text = "Cerrar"
	_info_dialog.min_size = Vector2i(560, 480)
	var iv := VBoxContainer.new()
	iv.size_flags_vertical = Control.SIZE_EXPAND_FILL
	_info_text = TextEdit.new()
	_info_text.editable = false
	_info_text.wrap_mode = TextEdit.LINE_WRAPPING_BOUNDARY
	_info_text.size_flags_vertical = Control.SIZE_EXPAND_FILL
	iv.add_child(_info_text)
	_info_dialog.add_child(iv)
	add_child(_info_dialog)

	return vbox


func _show_history_tab() -> void:
	if _tabs == null or _tab_history == null:
		return
	_tabs.current_tab = _tabs.get_tab_idx_from_control(_tab_history)


func _refresh_history() -> void:
	var typ := _h_type.get_item_text(_h_type.selected)
	var q := "/api/v1/game-dev/history?limit=20"
	if typ != "all":
		q += "&type=" + typ
	_http_get(Pending.HISTORY_LIST, q)


func _handle_history_list_response(resp: Dictionary) -> void:
	_history_entries.clear()
	_h_list.clear()
	var entries: Array = resp.get("entries", [])
	for e in entries:
		if typeof(e) != TYPE_DICTIONARY:
			continue
		_history_entries.append(e)
		var label := "%s · %s · %s" % [
			str(e.get("type", "?")),
			str(e.get("created_at", "")).substr(0, 19),
			_truncate(str(e.get("summary", "")), 60),
		]
		_h_list.add_item(label)
	if _history_entries.is_empty():
		_set_status("Historial vacío en el sidecar")
	else:
		_set_status("Historial: %d entradas (click para ver/restaurar)" % _history_entries.size())


func _on_history_selected(index: int) -> void:
	if index < 0 or index >= _history_entries.size():
		return
	var e: Dictionary = _history_entries[index]
	var typ := str(e.get("type", ""))
	var hid := str(e.get("id", ""))
	match typ:
		"design", "translate":
			_history_detail_type = typ
			_http_get(Pending.HISTORY_GET, "/api/v1/game-dev/history/%s" % hid)
		"asset":
			# Solo metadata — el binario no se restaura
			_show_asset_info(e)
		_:
			_set_status("Entrada tipo '%s' sin vista previa" % typ)


func _handle_history_get_response(resp: Dictionary) -> void:
	var text := str(resp.get("response_text", ""))
	if text.strip_edges().is_empty():
		_set_status("Entrada sin response_text: %s" % str(resp.get("error", "?")))
		return
	var typ := str(resp.get("type", _history_detail_type))
	_history_detail_type = typ
	_history_text.text = text
	_history_dialog.set_meta("target", typ)
	_history_dialog.popup_centered()
	_set_status("Historial: entrada %s cargada — 'Restaurar' la lleva al tab correspondiente" % typ)


func _on_history_restore() -> void:
	var target := str(_history_dialog.get_meta("target", ""))
	if target == "design":
		_d_out.text = _history_text.text
		_set_status("✅ GDD restaurado desde el historial")
	elif target == "translate":
		_t_out.text = _history_text.text
		_set_status("✅ Código restaurado desde el historial")
	else:
		_set_status("Nada que restaurar (target: %s)" % target)


# --- Info dialog (manifest / asset entries) ---

func _show_asset_info(meta: Dictionary) -> void:
	if _info_dialog == null:
		return
	var lines: Array[String] = []
	var keys := meta.keys()
	keys.sort()
	for k in keys:
		var v := str(meta[k])
		if v.length() > 500:
			v = v.substr(0, 500) + "…"
		lines.append("%s: %s" % [k, v])
	_info_text.text = "\n".join(lines) if not lines.is_empty() else "(vacío)"
	_info_dialog.popup_centered()


# ============================================================================
# FILE HELPERS
# ============================================================================

func _save_asset(asset_id: String, base64_data: String) -> String:
	DirAccess.make_dir_recursive_absolute(ASSET_DIR)
	var ext := "png"
	var head := base64_data.substr(0, 30)
	if head.begins_with("/9j/"):
		ext = "jpg"
	elif head.begins_with("UklGR"):
		ext = "webp"
	elif head.contains("JVBERi"):
		ext = "pdf"

	var path := "%s/%s.%s" % [ASSET_DIR, asset_id.substr(0, 8), ext]
	var raw := Marshalls.base64_to_raw(base64_data)
	if raw.is_empty():
		_log_append("⚠ base64 vacío o inválido para %s\n" % asset_id)
		return ""
	var f := FileAccess.open(path, FileAccess.WRITE)
	if f == null:
		_log_append("⚠ no se pudo escribir %s\n" % path)
		return ""
	f.store_buffer(raw)
	f.close()

	var fs := EditorInterface.get_resource_filesystem()
	if fs:
		fs.update_file(path)
		fs.scan()
	return path


## Muestra el asset generado como preview arrastrable (type "files" → la
## vista 2D/3D del editor crea el nodo igual que al arrastrar del FileSystem).
func _show_asset_preview(path: String) -> void:
	if _a_preview == null:
		return
	var tex := _texture_from_file(path)
	if tex == null:
		_a_preview.visible = false
		return
	_a_preview.texture = tex
	_a_preview.drag_files = PackedStringArray([path])
	_a_preview.visible = true
	_a_preview_lbl.text = "Último asset: %s\nArrastralo a la escena → crea Sprite2D." % path.get_file()


func _texture_from_file(path: String) -> Texture2D:
	var ext := path.get_extension().to_lower()
	var bytes := FileAccess.get_file_as_bytes(path)
	if bytes.is_empty():
		return null
	var img := Image.new()
	var err := Error.OK
	match ext:
		"png":
			err = img.load_png_from_buffer(bytes)
		"jpg", "jpeg":
			err = img.load_jpg_from_buffer(bytes)
		"webp":
			err = img.load_webp_from_buffer(bytes)
		_:
			err = Error.ERR_FILE_UNRECOGNIZED
	if err != Error.OK or img.is_empty():
		return null
	return ImageTexture.create_from_image(img)


func _save_text(content: String, dir: String, prefix: String) -> void:
	if content.strip_edges().is_empty():
		_set_status("No hay contenido para guardar")
		return
	DirAccess.make_dir_recursive_absolute(dir)
	var path := "%s/%s_%s.txt" % [dir, prefix, Time.get_datetime_string_from_system().replace(":", "-").replace("T", "_")]
	var f := FileAccess.open(path, FileAccess.WRITE)
	if f == null:
		_set_status("No se pudo escribir %s" % path)
		return
	f.store_string(content)
	f.close()
	var fs := EditorInterface.get_resource_filesystem()
	if fs:
		fs.update_file(path)
		fs.scan()
	_set_status("💾 Guardado en %s" % path)


func _open_dir(dir: String) -> void:
	DirAccess.make_dir_recursive_absolute(dir)
	OS.shell_open(ProjectSettings.globalize_path(dir))


# ============================================================================
# UI STATE
# ============================================================================

func _set_busy(busy: bool) -> void:
	_busy = busy
	if busy:
		_status.text = "Generando… (LLM local puede tardar)"


func _set_status(text: String) -> void:
	_status.text = text


func _log_append(text: String) -> void:
	_log.text += text
	_log.set_caret_line(_log.get_line_count() - 1)
