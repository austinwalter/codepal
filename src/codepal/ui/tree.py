"""Tree view utilities for file listings."""

from pathlib import Path

from rich.tree import Tree


def build_file_tree(file_paths: list[str], root_label: str = "Files") -> Tree:
    """Build a Rich Tree from a list of file paths.

    Args:
        file_paths: List of file paths
        root_label: Label for the root node

    Returns:
        Rich Tree with nested directory structure
    """
    tree = Tree(f"[bold]{root_label}[/bold]")

    # Build nested structure
    path_tree: dict = {}
    for file_path in file_paths:
        parts = Path(file_path).parts
        current = path_tree
        for part in parts[:-1]:
            if part not in current:
                current[part] = {}
            current = current[part]
        # Mark file (leaf node with None value)
        if parts:
            current[parts[-1]] = None

    def add_to_tree(node: Tree, subtree: dict) -> None:
        # Sort: directories first, then files
        dirs = [(k, v) for k, v in subtree.items() if v is not None]
        files = [(k, v) for k, v in subtree.items() if v is None]

        for name, children in sorted(dirs):
            branch = node.add(f"[bold blue]{name}/[/bold blue]")
            add_to_tree(branch, children)

        for name, _ in sorted(files):
            node.add(f"[green]{name}[/green]")

    add_to_tree(tree, path_tree)
    return tree


def files_to_tree(content: str) -> Tree | None:
    """Convert newline-separated file list to tree.

    Args:
        content: Newline-separated list of file paths

    Returns:
        Rich Tree or None if content is empty/error
    """
    lines = [line.strip() for line in content.strip().split("\n") if line.strip()]

    if not lines:
        return None

    # Check for error or "no files" messages
    first_line = lines[0].lower()
    if first_line.startswith("no files") or first_line.startswith("error"):
        return None

    return build_file_tree(lines)
