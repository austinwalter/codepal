"""CLI interface for Codepal."""

import asyncio
import sys

import click

from codepal.agent.loop import AgentLoop
from codepal.config import get_settings
from codepal.tools.bash_tool import BashTool
from codepal.tools.file_edit import EditTool
from codepal.tools.file_read import ReadTool
from codepal.tools.file_write import WriteTool
from codepal.tools.glob_tool import GlobTool
from codepal.tools.grep_tool import GrepTool
from codepal.tools.registry import ToolRegistry
from codepal.ui.console import (
    console,
    create_spinner,
    get_user_input,
    print_assistant_text,
    print_error,
    print_input_options,
    print_status,
    print_tool_result,
    print_tool_use,
    print_welcome,
    set_theme,
)
from codepal.ui.progress import create_bash_progress

__version__ = "0.1.0"


def setup_tools(
    bash_timeout_ms: int = 120000,
    allowed_tools: list[str] | None = None,
    disallowed_tools: list[str] | None = None,
) -> ToolRegistry:
    """Set up and register all tools."""
    registry = ToolRegistry()

    all_tools = {
        "Read": ReadTool(),
        "Write": WriteTool(),
        "Edit": EditTool(),
        "Glob": GlobTool(),
        "Grep": GrepTool(),
        "Bash": BashTool(default_timeout_ms=bash_timeout_ms),
    }

    for name, tool in all_tools.items():
        if allowed_tools is not None and name not in allowed_tools:
            continue
        if disallowed_tools is not None and name in disallowed_tools:
            continue
        registry.register(tool)

    return registry


async def run_agent_loop(agent: AgentLoop, user_input: str, print_mode: bool = False) -> None:
    """Run agent loop and display results."""
    spinner = None
    bash_progress = None

    async for event_type, data in agent.run(user_input):
        if event_type == "thinking":
            if not print_mode:
                if data["status"] == "start":
                    spinner = create_spinner("Thinking...")
                    spinner.__enter__()
                elif data["status"] == "stop" and spinner:
                    spinner.__exit__(None, None, None)
                    spinner = None
        elif event_type == "text":
            if print_mode:
                print(data["content"], end="", flush=True)
            else:
                print_assistant_text(data["content"])
        elif event_type == "tool_use":
            if not print_mode:
                print_tool_use(data["name"], data["input"])
                # Start bash progress spinner for Bash tool
                if data["name"] == "Bash":
                    timeout = data["input"].get("timeout", 120000)
                    command = data["input"].get("command", "")
                    bash_progress = create_bash_progress(command, timeout)
                    bash_progress.__enter__()
        elif event_type == "tool_result":
            # Stop bash progress spinner if running
            if bash_progress:
                bash_progress.__exit__(None, None, None)
                bash_progress = None
            if not print_mode:
                print_tool_result(
                    data["name"],
                    data["result"],
                    data.get("is_error", False),
                    data.get("metadata"),
                )
        elif event_type == "error":
            if print_mode:
                print(f"Error: {data['message']}", file=sys.stderr)
            else:
                print_error(data["message"])
        elif event_type == "done":
            if data["stop_reason"] == "max_iterations":
                if print_mode:
                    print("Error: Maximum iterations reached", file=sys.stderr)
                else:
                    print_error("Maximum iterations reached")

    # Ensure spinners are stopped
    if spinner:
        spinner.__exit__(None, None, None)
    if bash_progress:
        bash_progress.__exit__(None, None, None)

    if print_mode:
        print()


async def interactive_chat(agent: AgentLoop, verbose: bool = False) -> None:
    """Run interactive chat session."""
    print_welcome()

    while True:
        try:
            user_input = get_user_input()

            if user_input.lower() in ("exit", "quit"):
                console.print("[dim]Goodbye![/dim]")
                break

            if not user_input.strip():
                continue

            if user_input.strip() == "?":
                print_input_options()
                continue

            if user_input.strip() == "/reset":
                agent.reset()
                print_status("Conversation reset")
                continue

            console.print()
            await run_agent_loop(agent, user_input)
            console.print()

        except KeyboardInterrupt:
            console.print("\n[dim]Interrupted. Type 'exit' to quit.[/dim]")
            continue
        except EOFError:
            console.print("\n[dim]Goodbye![/dim]")
            break
        except Exception as e:
            print_error(str(e))
            if verbose:
                import traceback
                console.print(f"[dim]{traceback.format_exc()}[/dim]")


def parse_tools_list(tools_str: str | None) -> list[str] | None:
    """Parse comma or space-separated tools list."""
    if not tools_str:
        return None
    tools = []
    for part in tools_str.replace(",", " ").split():
        if part.strip():
            tools.append(part.strip())
    return tools if tools else None


class AliasedGroup(click.Group):
    """Click group that handles subcommand detection with nargs=-1 prompt."""

    def resolve_command(
        self, ctx: click.Context, args: list[str]
    ) -> tuple[str | None, click.Command | None, list[str]]:
        cmd_name, cmd, remaining = super().resolve_command(ctx, args)
        if cmd is not None:
            return cmd_name, cmd, remaining

        for i, arg in enumerate(args):
            if arg.startswith("-"):
                continue
            if arg in self.commands:
                new_args = [arg] + args[:i] + args[i + 1:]
                return super().resolve_command(ctx, new_args)
            break

        return cmd_name, cmd, remaining


@click.group(cls=AliasedGroup, invoke_without_command=True)
@click.argument("prompt", required=False, nargs=-1)
@click.option(
    "-p", "--print",
    "print_mode",
    is_flag=True,
    help="Print response and exit (non-interactive mode)",
)
@click.option(
    "--model",
    help="Model to use (e.g. 'sonnet', 'opus', or full model name)",
)
@click.option(
    "--system-prompt",
    help="System prompt to use for the session",
)
@click.option(
    "--append-system-prompt",
    help="Append to the default system prompt",
)
@click.option(
    "--allowed-tools",
    help="Comma or space-separated list of tool names to allow",
)
@click.option(
    "--disallowed-tools",
    help="Comma or space-separated list of tool names to deny",
)
@click.option(
    "--max-turns",
    type=int,
    help="Maximum number of agent turns",
)
@click.option(
    "-d", "--debug",
    is_flag=True,
    help="Enable debug mode",
)
@click.option(
    "--verbose",
    is_flag=True,
    help="Enable verbose output",
)
@click.option(
    "--theme",
    type=click.Choice(["default", "dark", "light", "minimal"]),
    help="UI color theme",
)
@click.version_option(version=__version__, prog_name="codepal")
@click.pass_context
def main(
    ctx: click.Context,
    prompt: tuple[str, ...],
    print_mode: bool,
    model: str | None,
    system_prompt: str | None,
    append_system_prompt: str | None,
    allowed_tools: str | None,
    disallowed_tools: str | None,
    max_turns: int | None,
    debug: bool,
    verbose: bool,
    theme: str | None,
) -> None:
    """Codepal - AI-powered coding assistant.

    Starts an interactive session by default, use -p/--print for non-interactive output.

    \b
    Examples:
      codepal                           # Interactive mode
      codepal "explain this code"       # Interactive with initial prompt
      codepal -p "list files"           # Print mode (non-interactive)
      codepal --model opus "help me"    # Use specific model
    """
    if ctx.invoked_subcommand is not None:
        return

    # Handle case where subcommand was parsed as prompt argument
    if prompt and prompt[0] in main.commands:
        cmd = main.commands[prompt[0]]
        remaining_args = list(prompt[1:])
        with cmd.make_context(prompt[0], remaining_args, parent=ctx) as sub_ctx:
            cmd.invoke(sub_ctx)
        return

    # Set theme early (before any output)
    if theme:
        set_theme(theme)

    try:
        settings = get_settings()
    except Exception as e:
        print_error(f"Configuration error: {e}")
        print_error("Make sure ANTHROPIC_API_KEY is set")
        sys.exit(1)

    # Override settings with CLI options
    if model:
        model_aliases = {
            "sonnet": "claude-sonnet-4-5-20250929",
            "opus": "claude-opus-4-5-20251101",
            "haiku": "claude-haiku-3-5-20241022",
        }
        settings.model = model_aliases.get(model, model)

    if max_turns:
        settings.max_iterations = max_turns

    # Parse tool filtering
    allowed = parse_tools_list(allowed_tools)
    disallowed = parse_tools_list(disallowed_tools)

    # Setup tools
    registry = setup_tools(
        bash_timeout_ms=settings.bash_timeout_ms,
        allowed_tools=allowed,
        disallowed_tools=disallowed,
    )

    # Create agent
    agent = AgentLoop(
        registry,
        system_prompt=system_prompt,
        append_system_prompt=append_system_prompt,
    )

    # Join prompt tuple into string
    prompt_text = " ".join(prompt) if prompt else ""

    if print_mode:
        if not prompt_text:
            print_error("Error: --print requires a prompt")
            sys.exit(1)
        asyncio.run(run_agent_loop(agent, prompt_text, print_mode=True))
    elif prompt_text:
        asyncio.run(run_interactive_with_prompt(agent, prompt_text, verbose))
    else:
        asyncio.run(interactive_chat(agent, verbose))


async def run_interactive_with_prompt(
    agent: AgentLoop,
    initial_prompt: str,
    verbose: bool = False,
) -> None:
    """Run interactive session with an initial prompt."""
    print_welcome()
    console.print(f"[dim]> {initial_prompt}[/dim]\n")

    await run_agent_loop(agent, initial_prompt)
    console.print()

    while True:
        try:
            user_input = get_user_input()

            if user_input.lower() in ("exit", "quit"):
                console.print("[dim]Goodbye![/dim]")
                break

            if not user_input.strip():
                continue

            if user_input.strip() == "?":
                print_input_options()
                continue

            if user_input.strip() == "/reset":
                agent.reset()
                print_status("Conversation reset")
                continue

            console.print()
            await run_agent_loop(agent, user_input)
            console.print()

        except KeyboardInterrupt:
            console.print("\n[dim]Interrupted. Type 'exit' to quit.[/dim]")
            continue
        except EOFError:
            console.print("\n[dim]Goodbye![/dim]")
            break
        except Exception as e:
            print_error(str(e))
            if verbose:
                import traceback
                console.print(f"[dim]{traceback.format_exc()}[/dim]")


# ============================================================================
# Subcommands
# ============================================================================

@main.command()
def doctor() -> None:
    """Check the health of your Codepal installation."""
    console.print("\n[bold]Codepal Doctor[/bold]\n")

    checks = []

    # Check API key
    import os
    if os.environ.get("ANTHROPIC_API_KEY"):
        checks.append(("API Key", True, "ANTHROPIC_API_KEY is set"))
    else:
        checks.append(("API Key", False, "ANTHROPIC_API_KEY is not set"))

    # Check Python version
    import platform
    py_version = platform.python_version()
    py_ok = sys.version_info >= (3, 11)
    checks.append(("Python", py_ok, f"Python {py_version}"))

    # Check dependencies
    try:
        import anthropic
        checks.append(("Anthropic SDK", True, f"anthropic {anthropic.__version__}"))
    except ImportError:
        checks.append(("Anthropic SDK", False, "Not installed"))

    try:
        from importlib.metadata import version as get_version
        rich_version = get_version("rich")
        checks.append(("Rich", True, f"rich {rich_version}"))
    except Exception:
        checks.append(("Rich", False, "Not installed or version unavailable"))

    # Print results
    for name, ok, detail in checks:
        status = "[green]✓[/green]" if ok else "[red]✗[/red]"
        console.print(f"  {status} {name}: {detail}")

    console.print()

    all_ok = all(ok for _, ok, _ in checks)
    if all_ok:
        console.print("[green]All checks passed![/green]")
    else:
        console.print("[yellow]Some checks failed. See above for details.[/yellow]")
        sys.exit(1)


@main.command()
def tools() -> None:
    """List available tools."""
    registry = setup_tools()

    console.print("\n[bold]Available Tools[/bold]\n")
    for tool_def in registry.get_all_definitions():
        console.print(f"[bold blue]{tool_def['name']}[/bold blue]")
        desc_lines = tool_def["description"].strip().split("\n")
        console.print(f"  {desc_lines[0]}")
        console.print()


def cli() -> None:
    """Entry point wrapper for main CLI."""
    main()


if __name__ == "__main__":
    cli()
