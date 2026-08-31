# ByeBut Valuation System — Bash completion
#
# Installation:
#   Option A (eval, recommended):
#     echo 'eval "$(node /path/to/dist/main.js completion bash)"' >> ~/.bashrc
#     source ~/.bashrc
#
#   Option B (source file directly):
#     source /path/to/scripts/completion.bash
#
#   Option C (system-wide, requires root):
#     cp scripts/completion.bash /etc/bash_completion.d/byebut

_byebut_complete() {
  local cur prev words cword
  _init_completion 2>/dev/null || {
    # Fallback for environments without bash-completion helpers
    COMPREPLY=()
    cur="${COMP_WORDS[COMP_CWORD]}"
    prev="${COMP_WORDS[COMP_CWORD-1]}"
  }

  local subcommands="analyze valorate export completion help"
  local global_opts="--workspace -w --config -c --dry-run --verbose -v --json -j --interactive -i --help -h"
  local analyze_opts="--workspace -w --config -c --json -j --verbose -v --help -h"
  local valorate_opts="--workspace -w --config -c --dry-run --verbose -v --json -j --interactive -i --help -h"
  local export_opts="--from -f --out -o --dry-run --verbose -v --json -j --help -h"
  local completion_shells="bash zsh"

  # First argument: subcommand
  if [[ ${COMP_CWORD} -eq 1 ]]; then
    COMPREPLY=( $(compgen -W "${subcommands}" -- "${cur}") )
    return 0
  fi

  local subcommand="${COMP_WORDS[1]}"

  case "${subcommand}" in
    analyze)
      case "${prev}" in
        --workspace|-w)
          COMPREPLY=( $(compgen -d -- "${cur}") )
          ;;
        --config|-c)
          COMPREPLY=( $(compgen -f -X '!*.yaml' -- "${cur}") \
                      $(compgen -f -X '!*.yml'  -- "${cur}") )
          ;;
        *)
          COMPREPLY=( $(compgen -W "${analyze_opts}" -- "${cur}") )
          ;;
      esac
      ;;

    valorate)
      case "${prev}" in
        --workspace|-w)
          COMPREPLY=( $(compgen -d -- "${cur}") )
          ;;
        --config|-c)
          COMPREPLY=( $(compgen -f -X '!*.yaml' -- "${cur}") \
                      $(compgen -f -X '!*.yml'  -- "${cur}") )
          ;;
        *)
          COMPREPLY=( $(compgen -W "${valorate_opts}" -- "${cur}") )
          ;;
      esac
      ;;

    export)
      case "${prev}" in
        --from|-f)
          COMPREPLY=( $(compgen -f -X '!*.json' -- "${cur}") )
          COMPREPLY+=( "-" )   # stdin shorthand
          ;;
        --out|-o)
          COMPREPLY=( $(compgen -d -- "${cur}") )
          ;;
        *)
          COMPREPLY=( $(compgen -W "${export_opts}" -- "${cur}") )
          ;;
      esac
      ;;

    completion)
      COMPREPLY=( $(compgen -W "${completion_shells}" -- "${cur}") )
      ;;

    help)
      COMPREPLY=( $(compgen -W "${subcommands}" -- "${cur}") )
      ;;

    *)
      COMPREPLY=( $(compgen -W "${subcommands} ${global_opts}" -- "${cur}") )
      ;;
  esac

  return 0
}

# Register completion for common invocation forms
complete -F _byebut_complete byebut
complete -F _byebut_complete "node dist/main.js"
complete -F _byebut_complete "npx byebut"
