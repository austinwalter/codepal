"""CLI interface for Claude Agent."""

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
    get_user_input,
    print_assistant_text,
    print_error,
    print_status,
    print_tool_result,
    print_tool_use,
    print_welcome,
)


def setup_tools(bash_timeout_ms: int = 120000) -> ToolRegistry:
    """Set up and register all tools.

    Args:
        bash_timeout_ms: Timeout for bash commands in milliseconds

    Returns:
        Configured tool registry
    """
    registry = ToolRegistry()

    # Register file tools
    registry.register(ReadTool())
    registry.register(WriteTool())
    registry.register(EditTool())

    # Register search tools
    registry.register(GlobTool())
    registry.register(GrepTool())

    # Register bash tool
    registry.register(BashTool(default_timeout_ms=bash_timeout_ms))

    return registry


async def run_agent_loop(agent: AgentLoop, user_input: str) -> None:
    """Run agent loop and display results.

    Args:
        agent: Agent loop instance
        user_input: User message
    """
    async for event_type, data in agent.run(user_input):
        if event_type == "text":
            print_assistant_text(data["content"])
        elif event_type == "tool_use":
            print_tool_use(data["name"], data["input"])
        elif event_type == "tool_result":
            print_tool_result(
                data["name"],
                data["result"],
                data.get("is_error", False),
            )
        elif event_type == "error":
            print_error(data["message"])
        elif event_type == "done":
            if data["stop_reason"] == "max_iterations":
                print_error("Maximum iterations reached")


async def interactive_chat() -> None:
    """Run interactive chat session."""
    print_welcome()

    settings = get_settings()
    registry = setup_tools(bash_timeout_ms=settings.bash_timeout_ms)
    agent = AgentLoop(registry)

    while True:
        try:
            user_input = get_user_input()

            if user_input.lower() in ("exit", "quit"):
                console.print("[dim]Goodbye![/dim]")
                break

            if not user_input.strip():
                continue

            if user_input.strip() == "/reset":
                agent.reset()
                print_status("Conversation reset")
                continue

            console.print()  # Add spacing

            await run_agent_loop(agent, user_input)

            console.print()  # Add spacing

        except KeyboardInterrupt:
            console.print("\n[dim]Interrupted. Type 'exit' to quit.[/dim]")
            continue
        except EOFError:
            console.print("\n[dim]Goodbye![/dim]")
            break
        except Exception as e:
            print_error(str(e))


async def single_prompt(prompt: str) -> None:
    """Run a single prompt and exit.

    Args:
        prompt: User prompt to execute
    """
    settings = get_settings()
    registry = setup_tools(bash_timeout_ms=settings.bash_timeout_ms)
    agent = AgentLoop(registry)

    await run_agent_loop(agent, prompt)


@click.group()
@click.version_option(package_name="claude-agent")
def main() -> None:
    """Claude Agent - AI-powered coding assistant."""
    pass


@main.command()
@click.option(
    "-p", "--prompt",
    help="Single prompt to execute (non-interactive mode)",
)
def chat(prompt: str | None) -> None:
    """Start a chat session with the agent.

    In interactive mode, type messages and get responses.
    Use -p/--prompt for single-prompt mode.
    """
    try:
        # Validate settings early
        get_settings()
    except Exception as e:
        print_error(f"Configuration error: {e}")
        print_error("Make sure ANTHROPIC_API_KEY is set")
        sys.exit(1)

    if prompt:
        asyncio.run(single_prompt(prompt))
    else:
        asyncio.run(interactive_chat())


@main.command()
def tools() -> None:
    """List available tools."""
    registry = setup_tools()

    console.print("\n[bold]Available Tools[/bold]\n")
    for tool_def in registry.get_all_definitions():
        console.print(f"[bold blue]{tool_def['name']}[/bold blue]")
        # Print first line of description
        desc_lines = tool_def['description'].strip().split('\n')
        console.print(f"  {desc_lines[0]}")
        console.print()


if __name__ == "__main__":
    main()
