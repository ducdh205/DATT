"""P2 tools: guests review a completed stay (write, confirmed), hosts read their revenue / occupancy stats."""

from datetime import date

from langchain_core.tools import BaseTool
from pydantic import Field

from app.agent.tools.deps import API, ToolArgs, ToolDeps, iso, make_tool, render


class CreateReviewArgs(ToolArgs):
    booking_id: int = Field(description="Id đơn đặt phòng đã hoàn thành")
    rating: int = Field(ge=1, le=5, description="Số sao 1-5")
    comment: str = Field(min_length=1, max_length=2000, description="Nhận xét của khách")


class HostStatsArgs(ToolArgs):
    from_date: date = Field(description="Từ ngày YYYY-MM-DD")
    to_date: date = Field(description="Đến ngày YYYY-MM-DD (tối đa 366 ngày sau from_date)")


def guest_extra_tools(deps: ToolDeps) -> list[BaseTool]:
    c = deps.client

    async def create_review(booking_id: int, rating: int, comment: str) -> str:
        return render(await c.post(f"{API}/reviews", json={"bookingId": booking_id, "rating": rating, "comment": comment}))

    return [
        make_tool(
            "create_review",
            "Gửi đánh giá (1-5 sao và nhận xét) cho một đơn đặt phòng ĐÃ HOÀN THÀNH của khách; mỗi đơn chỉ đánh giá một lần. Cần khách xác nhận.",
            CreateReviewArgs,
            create_review,
        )
    ]


def host_extra_tools(deps: ToolDeps) -> list[BaseTool]:
    c = deps.client

    async def get_host_stats(from_date: date, to_date: date) -> str:
        return render(await c.get(f"{API}/stats/host", params={"from": iso(from_date), "to": iso(to_date)}))

    return [
        make_tool(
            "get_host_stats",
            "Thống kê của chủ nhà trong một khoảng ngày: doanh thu, số đơn (đã xác nhận + hoàn thành), công suất phòng, chia theo tháng.",
            HostStatsArgs,
            get_host_stats,
        )
    ]
