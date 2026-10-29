#compdef byebut
# ByeBut Valuation System — Zsh completion
#
# Installation:
#   Option A (eval, recommended):
#     echo 'eval "$(node /path/to/dist/main.js completion zsh)"' >> ~/.zshrc
#     source ~/.zshrc
#
#   Option B (fpath):
#     cp scripts/completion.zsh ~/.zsh/completions/_byebut
#     # Add to ~/.zshrc: fpath=(~/.zsh/completions $fpath)
#     compinit
#
#   Option C (source directly):
#     source /path/to/scripts/completion.zsh

_byebut() {
  local context state state_descr line
  typeset -A opt_args

  local -a subcommands
  subcommands=(
    'analyze:Scan + analyze workspace only (no valuation)'
    'valorate:Full pipeline: scan → analyze → calculate → report'
    'export:Generate reports from existing analysis JSON'
    'completion:Print shell completion script (bash|zsh)'
    'help:Show help message'
  )

  _arguments -C \
    '(-h --help)'{-h,--help}'[Show help]' \
    '(-v --verbose)'{-v,--verbose}'[Enable verbose logging]' \
    '(-j --json)'{-j,--json}'[Output JSON to stdout (pipe-friendly)]' \
    '1: :_byebut_subcommands' \
    '*::subcommand args:->args'

  case $state in
    args)
      case $words[1] in
        analyze)    _byebut_cmd_analyze   ;;
        valorate)   _byebut_cmd_valorate  ;;
        export)     _byebut_cmd_export    ;;
        completion) _byebut_cmd_completion ;;
        help)       _byebut_subcommands   ;;
      esac
      ;;
  esac
}

_byebut_subcommands() {
  local -a cmds
  cmds=(
    'analyze:Scan + analyze workspace only (no valuation)'
    'valorate:Full pipeline: scan → analyze → calculate → report'
    'export:Generate reports from existing analysis JSON'
    'completion:Print shell completion script'
    'help:Show help'
  )
  _describe 'byebut subcommand' cmds
}

_byebut_cmd_analyze() {
  _arguments \
    '(-w --workspace)'{-w,--workspace}'[Path to workspace]:workspace directory:_files -/' \
    '(-c --config)'{-c,--config}'[Config YAML file]:config file:_files -g "*.yaml"' \
    '(-j --json)'{-j,--json}'[Output JSON to stdout]' \
    '(-v --verbose)'{-v,--verbose}'[Verbose logging]' \
    '(-h --help)'{-h,--help}'[Show help for analyze]'
}

_byebut_cmd_valorate() {
  _arguments \
    '(-w --workspace)'{-w,--workspace}'[Path to workspace]:workspace directory:_files -/' \
    '(-c --config)'{-c,--config}'[Config YAML file]:config file:_files -g "*.yaml"' \
    '--dry-run[Skip writing output files]' \
    '(-i --interactive)'{-i,--interactive}'[Prompt for missing parameters]' \
    '(-j --json)'{-j,--json}'[Output JSON to stdout]' \
    '(-v --verbose)'{-v,--verbose}'[Verbose logging]' \
    '(-h --help)'{-h,--help}'[Show help for valorate]'
}

_byebut_cmd_export() {
  _arguments \
    '(-f --from)'{-f,--from}'[Analysis JSON (or - for stdin)]:json file:_files -g "*.json"' \
    '(-o --out)'{-o,--out}'[Output directory]:output directory:_files -/' \
    '--dry-run[Skip writing files; validate only]' \
    '(-j --json)'{-j,--json}'[Output result JSON to stdout]' \
    '(-v --verbose)'{-v,--verbose}'[Verbose logging]' \
    '(-h --help)'{-h,--help}'[Show help for export]'
}

_byebut_cmd_completion() {
  local -a shells
  shells=('bash:Bash completion script' 'zsh:Zsh completion script')
  _describe 'shell' shells
}

_byebut "$@"
