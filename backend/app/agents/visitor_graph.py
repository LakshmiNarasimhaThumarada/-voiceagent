from typing import Any, TypedDict
from uuid import UUID

from langgraph.graph import END, StateGraph
from sqlalchemy.ext.asyncio import AsyncSession

from app.db.models import User, VoiceSession
from app.tools.admin import ADMIN_TOOL_NAMES, execute_admin_tool
from app.tools.visitor import VISITOR_TOOL_NAMES, execute_visitor_tool
from app.voice.sessions import get_active_generation_id


class VisitorAgentState(TypedDict):
    tool_name: str
    arguments: dict[str, Any]
    turn_id: str
    task_id: str
    generation_id: int
    active_generation_id: int
    role: str
    status: str
    spoken_hint: str
    result_summary: str
    data: dict[str, Any]
    ui_commands: list[dict[str, Any]]


def build_visitor_tool_graph(
    *,
    db: AsyncSession,
    session: VoiceSession,
    user: User | None,
):
    """Compiles a fenced, RBAC-checked LangGraph state machine for visitor voice tools."""

    async def check_fencing_before(state: VisitorAgentState) -> VisitorAgentState:
        active_gen = await get_active_generation_id(session.id, session.current_generation_id)
        if state["generation_id"] < active_gen:
            return {
                **state,
                "active_generation_id": active_gen,
                "status": "superseded",
                "spoken_hint": "",
                "result_summary": "Cancelled due to a newer voice turn.",
                "data": {},
                "ui_commands": [],
            }
        return {**state, "active_generation_id": active_gen}

    def route_after_fence(state: VisitorAgentState) -> str:
        if state["status"] == "superseded":
            return END
        return "authorize"

    async def authorize_node(state: VisitorAgentState) -> VisitorAgentState:
        tool_name = state["tool_name"]
        if tool_name in VISITOR_TOOL_NAMES:
            return state
        if tool_name in ADMIN_TOOL_NAMES:
            if (
                user is not None
                and user.role == "admin"
                and session.role_snapshot == "admin"
            ):
                return state
            return {
                **state,
                "status": "forbidden",
                "spoken_hint": "Administrator access is required for that action.",
                "result_summary": f"RBAC blocked admin tool '{tool_name}'.",
                "data": {},
                "ui_commands": [],
            }
        return {
            **state,
            "status": "forbidden",
            "spoken_hint": "You do not have permission to run that tool.",
            "result_summary": f"Blocked unauthorized tool '{tool_name}'.",
            "data": {},
            "ui_commands": [],
        }

    def route_after_auth(state: VisitorAgentState) -> str:
        if state["status"] == "forbidden":
            return END
        return "execute"

    async def execute_node(state: VisitorAgentState) -> VisitorAgentState:
        if state["tool_name"] in ADMIN_TOOL_NAMES:
            assert user is not None
            outcome = await execute_admin_tool(
                db,
                session=session,
                admin=user,
                tool_name=state["tool_name"],
                arguments=state["arguments"],
                turn_id=UUID(state["turn_id"]),
                task_id=UUID(state["task_id"]),
                generation_id=state["generation_id"],
            )
        else:
            outcome = await execute_visitor_tool(
                db,
                session=session,
                user=user,
                tool_name=state["tool_name"],
                arguments=state["arguments"],
                turn_id=UUID(state["turn_id"]),
                task_id=UUID(state["task_id"]),
                generation_id=state["generation_id"],
            )
        return {
            **state,
            "status": outcome["status"],
            "spoken_hint": outcome["spoken_hint"],
            "result_summary": outcome["result_summary"],
            "data": outcome["data"],
            "ui_commands": outcome["ui_commands"],
        }

    async def check_fencing_after(state: VisitorAgentState) -> VisitorAgentState:
        active_gen = await get_active_generation_id(session.id, session.current_generation_id)
        if state["generation_id"] < active_gen:
            return {
                **state,
                "active_generation_id": active_gen,
                "status": "superseded",
                "spoken_hint": "",
                "result_summary": "Discarded stale tool result after interruption.",
                "data": {},
                "ui_commands": [],
            }
        return {**state, "active_generation_id": active_gen}

    graph = StateGraph(VisitorAgentState)
    graph.add_node("check_fence_before", check_fencing_before)
    graph.add_node("authorize", authorize_node)
    graph.add_node("execute", execute_node)
    graph.add_node("check_fence_after", check_fencing_after)

    graph.set_entry_point("check_fence_before")
    graph.add_conditional_edges("check_fence_before", route_after_fence)
    graph.add_conditional_edges("authorize", route_after_auth)
    graph.add_edge("execute", "check_fence_after")
    graph.add_edge("check_fence_after", END)
    return graph.compile()
