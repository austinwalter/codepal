"""CLI interface for Codepal."""

import asyncio
import json
import sys
from typing import Any

import click

from codepal.agent.loop import AgentLoop
from codepal.agent.prompts import build_context_section
from codepal.config import get_settings
from codepal.tools.bash_tool import BashTool
from codepal.tools.file_edit import EditTool
from codepal.tools.file_read import ReadTool
from codepal.tools.file_write import WriteTool
from codepal.tools.glob_tool import GlobTool
from codepal.tools.grep_tool import GrepTool
from codepal.tools.registry import ToolRegistry
from codepal.session import (
    delete_session,
    export_to_json,
    export_to_markdown,
    generate_session_id,
    get_latest_session_id,
    list_sessions,
    load_session,
    save_session,
)
from codepal.ui.console import (
    console,
    create_spinner,
    create_streaming_display,
    create_thinking_display,
    get_user_input_async,
    print_error,
    print_help,
    print_input_options,
    print_sessions_list,
    print_status,
    print_tool_result,
    print_tool_use,
    print_usage,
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


async def run_agent_loop(
    agent: AgentLoop,
    user_input: str,
    print_mode: bool = False,
    json_output: bool = False,
) -> None:
    """Run agent loop and display results."""
    # JSON output mode - collect all events and output structured JSON
    if json_output:
        result: dict[str, Any] = {
            "success": True,
            "response": "",
            "tool_calls": [],
            "usage": {},
            "stop_reason": None,
        }
        async for event_type, data in agent.run(user_input):
            if event_type == "text_delta":
                result["response"] += data["content"]
            elif event_type == "tool_use":
                result["tool_calls"].append({
                    "id": data["id"],
                    "name": data["name"],
                    "input": data["input"],
                })
            elif event_type == "tool_result":
                # Find matching tool call and add result
                for tc in result["tool_calls"]:
                    if tc["id"] == data["id"]:
                        tc["result"] = data["result"]
                        tc["is_error"] = data.get("is_error", False)
                        break
            elif event_type == "usage":
                result["usage"] = data
            elif event_type == "error":
                result["success"] = False
                result["error"] = data["message"]
            elif event_type == "done":
                result["stop_reason"] = data["stop_reason"]
        print(json.dumps(result, indent=2))
        return

    spinner = None
    bash_progress = None
    streaming_display = None
    thinking_display = None

    async for event_type, data in agent.run(user_input):
        if event_type == "thinking":
            if not print_mode:
                if data["status"] == "start":
                    spinner = create_spinner("Thinking...")
                    spinner.__enter__()
                elif data["status"] == "stop" and spinner:
                    spinner.__exit__(None, None, None)
                    spinner = None
        elif event_type == "thinking_start":
            # Extended thinking started
            if not print_mode:
                thinking_display = create_thinking_display()
                thinking_display.start()
        elif event_type == "thinking_delta":
            # Extended thinking chunk
            if not print_mode and thinking_display:
                thinking_display.append(data["content"])
        elif event_type == "thinking_done":
            # Extended thinking finished
            if thinking_display:
                thinking_display.finish()
                thinking_display = None
        elif event_type == "text_delta":
            # Streaming text chunks
            if print_mode:
                print(data["content"], end="", flush=True)
            else:
                if streaming_display is None:
                    streaming_display = create_streaming_display()
                streaming_display.append(data["content"])
        elif event_type == "text":
            # Complete text block (after streaming)
            if not print_mode and streaming_display:
                streaming_display.finish()
                streaming_display = None
            # In print mode, text was already printed via text_delta
        elif event_type == "tool_use":
            # Finish any streaming text before tool use
            if streaming_display:
                streaming_display.finish()
                streaming_display = None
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
        elif event_type == "usage":
            if not print_mode:
                print_usage(data)
        elif event_type == "summarizing":
            if not print_mode:
                if data["status"] == "start":
                    print_status("Summarizing conversation history...")
                elif data["status"] == "done" and data.get("summarized"):
                    print_status("Conversation summarized")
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

    # Ensure spinners and displays are stopped
    if spinner:
        spinner.__exit__(None, None, None)
    if bash_progress:
        bash_progress.__exit__(None, None, None)
    if streaming_display:
        streaming_display.finish()
    if thinking_display:
        thinking_display.finish()

    if print_mode:
        print()


async def interactive_chat(
    agent: AgentLoop,
    settings: Any,
    verbose: bool = False,
) -> None:
    """Run interactive chat session.

    Args:
        agent: The agent loop
        settings: Application settings
        verbose: Enable verbose output
    """
    print_welcome()

    # Generate session ID for auto-save
    current_session_id = generate_session_id()

    try:
        while True:
            try:
                user_input = await get_user_input_async()

                if user_input.lower() in ("exit", "quit"):
                    console.print("[dim]Goodbye![/dim]")
                    break

                if not user_input.strip():
                    continue

                if user_input.strip() == "?":
                    print_input_options()
                    continue

                if user_input.strip().startswith("/help"):
                    parts = user_input.strip().split(maxsplit=1)
                    topic = parts[1] if len(parts) > 1 else None
                    print_help(topic)
                    continue

                if user_input.strip() == "/reset":
                    agent.reset()
                    print_status("Conversation reset")
                    continue

                # Session commands
                if user_input.strip().startswith("/save"):
                    parts = user_input.strip().split(maxsplit=1)
                    name = parts[1] if len(parts) > 1 else None
                    path = save_session(agent.context, name=name, model=settings.model)
                    print_status(f"Session saved: {path.name}")
                    continue

                if user_input.strip().startswith("/load"):
                    parts = user_input.strip().split(maxsplit=1)
                    if len(parts) < 2:
                        print_error("Usage: /load <session_id>")
                        continue
                    try:
                        context, metadata = load_session(parts[1])
                        agent.context = context
                        print_status(f"Loaded session: {metadata['name']}")
                    except FileNotFoundError:
                        print_error(f"Session not found: {parts[1]}")
                    continue

                if user_input.strip() == "/sessions":
                    sessions = list_sessions()
                    print_sessions_list(sessions)
                    continue

                if user_input.strip().startswith("/export"):
                    parts = user_input.strip().split()
                    format_type = parts[1] if len(parts) > 1 else "markdown"
                    if format_type == "json":
                        path = export_to_json(agent.context)
                    else:
                        path = export_to_markdown(agent.context)
                    print_status(f"Exported to: {path}")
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
    finally:
        # Auto-save on exit if enabled and there are messages
        if settings.auto_save_sessions and len(agent.context.messages) > 0:
            save_session(
                agent.context,
                session_id=current_session_id,
                model=settings.model,
            )
            print_status(f"Session auto-saved: {current_session_id}")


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
@click.option(
    "--thinking/--no-thinking",
    default=None,
    help="Enable extended thinking mode",
)
@click.option(
    "--thinking-budget",
    type=int,
    help="Maximum tokens for thinking (default: 10000)",
)
@click.option(
    "--resume",
    "resume_session",
    help="Resume a previous session by ID",
)
@click.option(
    "--continue",
    "continue_last",
    is_flag=True,
    help="Continue the most recent session",
)
@click.option(
    "--json",
    "json_output",
    is_flag=True,
    help="Output response as JSON (for scripting)",
)
@click.option(
    "--max-cost",
    type=float,
    help="Maximum cost limit in USD before stopping",
)
@click.option(
    "--dry-run",
    is_flag=True,
    help="Preview tool actions without executing",
)
@click.option(
    "--context",
    "context_files",
    multiple=True,
    help="Files to include in context (can be specified multiple times)",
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
    thinking: bool | None,
    thinking_budget: int | None,
    resume_session: str | None,
    continue_last: bool,
    json_output: bool,
    max_cost: float | None,
    dry_run: bool,
    context_files: tuple[str, ...],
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
        # API key not found - prompt user to enter one
        from codepal.config import CONFIG_FILE, load_config, save_config

        console.print("\n[bold]Welcome to Codepal![/bold]\n")
        console.print("[dim]No API key found. Let's set one up.[/dim]\n")

        api_key = click.prompt(
            "Enter your Anthropic API key",
            hide_input=True,
        )

        if not api_key.strip():
            print_error("API key cannot be empty")
            sys.exit(1)

        # Save to config file
        config = load_config()
        config["apiKey"] = api_key
        save_config(config)

        console.print(f"\n[green]✓[/green] API key saved to {CONFIG_FILE}\n")

        # Reload settings
        try:
            settings = get_settings()
        except Exception:
            print_error("Failed to load settings after saving API key")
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

    # Apply thinking settings
    if thinking is not None:
        settings.enable_thinking = thinking
    if thinking_budget:
        settings.thinking_budget = thinking_budget

    # Apply cost and dry-run settings
    if max_cost is not None:
        settings.max_cost = max_cost
    if dry_run:
        settings.dry_run = dry_run

    # Parse tool filtering
    allowed = parse_tools_list(allowed_tools)
    disallowed = parse_tools_list(disallowed_tools)

    # Setup tools
    registry = setup_tools(
        bash_timeout_ms=settings.bash_timeout_ms,
        allowed_tools=allowed,
        disallowed_tools=disallowed,
    )

    # Build context section from provided files
    context_section = build_context_section(context_files) if context_files else ""

    # Combine append_system_prompt with context section
    full_append = ""
    if append_system_prompt:
        full_append = append_system_prompt
    if context_section:
        full_append = f"{full_append}\n\n{context_section}" if full_append else context_section

    # Create agent
    agent = AgentLoop(
        registry,
        system_prompt=system_prompt,
        append_system_prompt=full_append if full_append else None,
    )

    # Handle session resume/continue
    if continue_last:
        latest_id = get_latest_session_id()
        if latest_id:
            try:
                context, metadata = load_session(latest_id)
                agent.context = context
                print_status(f"Resuming session: {metadata['name']}")
            except Exception as e:
                print_error(f"Failed to load session: {e}")
    elif resume_session:
        try:
            context, metadata = load_session(resume_session)
            agent.context = context
            print_status(f"Resuming session: {metadata['name']}")
        except FileNotFoundError:
            print_error(f"Session not found: {resume_session}")
            sys.exit(1)

    # Join prompt tuple into string
    prompt_text = " ".join(prompt) if prompt else ""

    # Check for piped stdin input
    if not prompt_text and not sys.stdin.isatty():
        stdin_input = sys.stdin.read().strip()
        if stdin_input:
            prompt_text = stdin_input
            if not print_mode:
                print_mode = True  # Force print mode for piped input

    # JSON output implies print mode (non-interactive)
    if json_output:
        print_mode = True

    if print_mode:
        if not prompt_text:
            print_error("Error: --print requires a prompt")
            sys.exit(1)
        asyncio.run(run_agent_loop(agent, prompt_text, print_mode=True, json_output=json_output))
    elif prompt_text:
        asyncio.run(run_interactive_with_prompt(agent, prompt_text, settings, verbose))
    else:
        asyncio.run(interactive_chat(agent, settings, verbose))


async def run_interactive_with_prompt(
    agent: AgentLoop,
    initial_prompt: str,
    settings: Any,
    verbose: bool = False,
) -> None:
    """Run interactive session with an initial prompt.

    Args:
        agent: The agent loop
        initial_prompt: Initial prompt to run
        settings: Application settings
        verbose: Enable verbose output
    """
    print_welcome()
    console.print(f"[dim]> {initial_prompt}[/dim]\n")

    # Generate session ID for auto-save
    current_session_id = generate_session_id()

    try:
        await run_agent_loop(agent, initial_prompt)
        console.print()

        while True:
            try:
                user_input = await get_user_input_async()

                if user_input.lower() in ("exit", "quit"):
                    console.print("[dim]Goodbye![/dim]")
                    break

                if not user_input.strip():
                    continue

                if user_input.strip() == "?":
                    print_input_options()
                    continue

                if user_input.strip().startswith("/help"):
                    parts = user_input.strip().split(maxsplit=1)
                    topic = parts[1] if len(parts) > 1 else None
                    print_help(topic)
                    continue

                if user_input.strip() == "/reset":
                    agent.reset()
                    print_status("Conversation reset")
                    continue

                # Session commands
                if user_input.strip().startswith("/save"):
                    parts = user_input.strip().split(maxsplit=1)
                    name = parts[1] if len(parts) > 1 else None
                    path = save_session(agent.context, name=name, model=settings.model)
                    print_status(f"Session saved: {path.name}")
                    continue

                if user_input.strip().startswith("/load"):
                    parts = user_input.strip().split(maxsplit=1)
                    if len(parts) < 2:
                        print_error("Usage: /load <session_id>")
                        continue
                    try:
                        context, metadata = load_session(parts[1])
                        agent.context = context
                        print_status(f"Loaded session: {metadata['name']}")
                    except FileNotFoundError:
                        print_error(f"Session not found: {parts[1]}")
                    continue

                if user_input.strip() == "/sessions":
                    sessions = list_sessions()
                    print_sessions_list(sessions)
                    continue

                if user_input.strip().startswith("/export"):
                    parts = user_input.strip().split()
                    format_type = parts[1] if len(parts) > 1 else "markdown"
                    if format_type == "json":
                        path = export_to_json(agent.context)
                    else:
                        path = export_to_markdown(agent.context)
                    print_status(f"Exported to: {path}")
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
    finally:
        # Auto-save on exit if enabled and there are messages
        if settings.auto_save_sessions and len(agent.context.messages) > 0:
            save_session(
                agent.context,
                session_id=current_session_id,
                model=settings.model,
            )
            print_status(f"Session auto-saved: {current_session_id}")


# ============================================================================
# Subcommands
# ============================================================================

@main.command()
def doctor() -> None:
    """Check the health of your Codepal installation."""
    from codepal.config import CONFIG_FILE, get_api_key

    console.print("\n[bold]Codepal Doctor[/bold]\n")

    checks = []

    # Check API key
    api_key = get_api_key()
    if api_key:
        source = "environment" if "ANTHROPIC_API_KEY" in os.environ else str(CONFIG_FILE)
        checks.append(("API Key", True, f"Configured via {source}"))
    else:
        checks.append(("API Key", False, f"Not configured. Run 'codepal configure' or set ANTHROPIC_API_KEY"))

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


@main.command()
def configure() -> None:
    """Configure Codepal with your API key."""
    from codepal.config import CONFIG_FILE, load_config, save_config

    console.print("\n[bold]Codepal Configuration[/bold]\n")

    # Check if already configured
    config = load_config()
    if config.get("apiKey"):
        console.print(f"[dim]Existing config found at {CONFIG_FILE}[/dim]")
        if not click.confirm("Do you want to overwrite it?", default=False):
            console.print("[dim]Cancelled.[/dim]")
            return

    # Prompt for API key
    api_key = click.prompt(
        "Enter your Anthropic API key",
        hide_input=True,
    )

    if not api_key.startswith("sk-"):
        console.print("[yellow]Warning: API key doesn't start with 'sk-'[/yellow]")
        if not click.confirm("Continue anyway?", default=False):
            console.print("[dim]Cancelled.[/dim]")
            return

    # Save to config file
    config["apiKey"] = api_key
    save_config(config)

    console.print(f"\n[green]✓[/green] API key saved to {CONFIG_FILE}")
    console.print("[dim]You can now run 'codepal' to start.[/dim]\n")


def cli() -> None:
    """Entry point wrapper for main CLI."""
    main()


if __name__ == "__main__":
    cli()
