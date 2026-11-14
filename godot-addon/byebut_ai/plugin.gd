@tool
extends EditorPlugin

## ByeBut AI — EditorPlugin MVP
## Agrega un panel inferior "ByeBut AI" que genera assets vía
## rust-game-dev-sidecar (HTTP :8090). No requiere compilar el engine:
## el .dll FFI existe para una integración nativa futura.

var _panel: Control


func _enter_tree() -> void:
	_panel = preload("res://addons/byebut_ai/byebut_panel.gd").new()
	add_control_to_bottom_panel(_panel, "ByeBut AI")


func _exit_tree() -> void:
	if _panel:
		remove_control_from_bottom_panel(_panel)
		_panel.queue_free()
		_panel = null
