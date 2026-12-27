# RoomWeaver

周岚还在台上做开幕演讲，线上专访却已经要开始了。下午的展陈培训需要白板和录播，阶梯教室只配了录播。RoomWeaver 把这两处问题列在时间轴下方，方便会务人员一项项调整。

[English](#english) · [MIT](LICENSE) · #deClaude

![四间会议室的单日时间轴，15 场中 13 场已排入，下方列出人员和设备冲突](docs/preview.png)

## 试排一天

把仓库下载解压，双击 `index.html`。页面不联网，无需安装依赖。示例中的会场、人物和会议均为虚构。点右上角 EN 可切换界面语言，日程内容保持原样。

1. 在「线上媒体专访」右侧点「调整」，试用 10:30–11:30 的空档，点「应用并排程」。
2. 假设现场确认能调来一块白板。点左边的「阶梯教室」，在现有设备末尾加上 `、白板`，应用。培训的设备要求满足了，但它会撞上 14:30 的无障碍体验课。
3. 调整「展陈实操培训」，试用 13:00–14:30 的空档。此时 15 场都能排进去。

点日期或时钟改开放时段，点会议块或清单行编辑。手机上可横滑时间轴。从空白开始前先保存 JSON。页脚的「清空会议和场地」会连同会议室的设备清单一起移除。每次应用都会重排整天，可能移动其他会议。已固定的场次不会自动改换会议室或开场时刻。

**离开页面前请保存 JSON。** 日程只存在当前页面内，刷新会重新打开示例。「打开 JSON」可选择文件或直接编辑当前数据。点应用才会替换日程，解析或校验失败会保留原日程。读取失败后请另选 UTF-8 文件，或手动修改原文再应用。浏览器无法确认下载是否完成，编辑后关窗仍可能提示。

## 布置、撤场与固定场次

示例中，年度案例发布从 13:30 开到 15:30，提前 30 分钟布置、留 15 分钟撤场。云帆厅从 13:00 到 15:45 都不能交给别的会议。时间轴上的斜纹代表这两段占用，清单会显示完整占用时间。参会人从 15:30 就能参加别处的会议。

点开「嘉宾圆桌」，把「固定会议室」选为云帆厅，开场保留 10:45，布置填 15 分钟。应用后，时间轴不会悄悄挪走开幕演讲。它在 10:30 散会，还要用 15 分钟撤场。待调整区会显示两场的场地占用时段。将圆桌的固定开场改到 11:00 就能排入。

- 选定房间会同时固定开场。切回「自动排程」解除固定。修改会议室名称会更新引用，移除场地前须先解开或转移固定会议。
- 固定会议仍须满足容量、设备、时间窗和开放时段。固定项优先，彼此冲突时按会议录入顺序保留前面可排入的场次，后面的列入待调整。排程器只在剩余空档中尽量多排其他会议。
- 布置和撤场时间以分钟填写，按 15 分钟递增。会议时间窗只限制正式议程，场地开放时段须容纳从布置到撤场的全过程。系统不单独安排工作人员和跨场地通行时间。

## 排程范围

- 一天最多 12 间会议室、24 场会议，按 15 分钟递增，时间范围 00:00 至 23:45，不跨日。最晚结束包含会议时长。布置和撤场均默认为 0 分钟，相邻占用可以首尾相接。
- 人数用于核对容量。参会人字段只用填不能撞期的人，同名视为同一人。设备须全部匹配，人名和设备名称忽略首尾空格与大小写。每个列表最多 20 项。
- 排程器枚举符合开放时段、时间窗、容量和设备要求的位置。按可选位置从少到多搜索，同数按输入顺序。先试较早时段，同一时段先试较小的合适房间。回溯时也会尝试跳过一场，让更多会议排入。目标只看场次，相同场次保留首个方案。
- 每次搜索最多检查 150,000 个候选位置、展开 20,000 个节点。触及上限会标明，当前结果可能还有改进空间。冲突说明会列举一个受阻位置，建议空档以现有安排为准，可能超出原时间窗。应用后会重新核对全部条件。

## 文件与时间

- JSON 保存为版本 2，会议可带 `setup`、`teardown` 和 `fixed`（例如 `{"room":"云帆厅","start":"09:00"}`）。旧版 v1 文件仍可打开，按无布置、无撤场、未固定导入。旧版应用不能打开 v2 文件。可在「打开 JSON」里查看完整格式，文件上限 1 MiB。
- CSV 为带 BOM 的 UTF-8，包含待调整会议及原因、参会人和设备。末尾附布置、撤场分钟数，场地占用起止以及固定会议室和开场。公式起始字符前会加单引号。分享前请检查名单。
- ICS 仅包含已排入会议的标题、地点和正式议程起止时间，不含布置和撤场。日历按导入端的本地钟点解释，不做时区换算。每次导出生成新 UID，重复导入可能产生重复事件。不会发送邀请。

用 Node.js 22 或更新版本在仓库目录执行 `node --test`。测试覆盖固定场次、布置和撤场冲突、旧数据导入、回溯、搜索上限、数据校验、CSV 公式防护及 ICS 时间和转义折行。

## English

A keynote speaker is double-booked for a video interview. A workshop needs both recording equipment and a whiteboard. Open `index.html` locally and select **EN** to work through this fictional conference day. No build, network or account is needed. Changing language leaves the data intact.

Try the first suggested slot, 10:30–11:30, for the interview. Add `, 白板` (whiteboard) to the equipment in 阶梯教室, the second room. A class now blocks the workshop. Try its suggested 13:00–14:30 slot to fit all 15 sessions.

Select a room name, meeting, date or clock to edit it. On small screens, scroll the timeline sideways or use Meetings. Clear meetings and rooms also removes the room equipment lists. Every change replans the whole day. Fixed bookings never move automatically.

### Room use and fixed bookings

The 13:30–15:30 case presentation needs 30 minutes of setup and 15 minutes of teardown. The room stays occupied from 13:00 until 15:45. Stripes mark these extra periods. Attendees are available elsewhere at 15:30.

Try fixing the roundtable (嘉宾圆桌) to 云帆厅 at 10:45 with 15 minutes of setup. The opening talk ends at 10:30, but its teardown runs until 10:45. The conflict shows both room-use intervals. Edit the fixed start to 11:00 to make the roundtable fit.

Choosing a room fixes both the room and the start. Choose Automatic to release it. Renaming a room updates the bookings. Move or release them before removing the room. Fixed requests still need appropriate capacity and equipment, a valid meeting window and sufficient opening hours. They take precedence over flexible meetings. If fixed requests clash, the first feasible one in input order is kept and the other remains unscheduled.

### Scheduling rules

- One day, up to 12 rooms and 24 meetings. Times use 15-minute boundaries from 00:00 to 23:45. Room bookings may touch. Setup and teardown default to zero. The meeting window applies to the public session. The room must be open for the entire reservation. Travel time and staffing are not modeled.
- Headcount determines capacity. List only people who must avoid overlaps. Equal names identify the same person. Equipment and attendee names ignore surrounding whitespace and case. Each list supports 20 entries. All required equipment must be present.
- After placing fixed bookings, the solver tries the remaining meetings with the fewest valid placements first, breaking ties by input order. It tries earlier times and smaller suitable rooms first. Branch-and-bound search can skip a meeting to fit more sessions. The first schedule with the highest count wins.
- Search stops at 150,000 candidate checks or 20,000 expanded nodes. A warning means a better schedule might exist. Each conflict shows a representative blocker. Suggested slots use the current bookings and may require a new time window.

### Saving and exporting

Save JSON before closing or refreshing. The browser keeps no persistent copy. Open JSON accepts v1 and v2 scenes up to 1 MiB or edits to the displayed JSON. Old scenes open with no buffers or fixed bookings. Saves use v2, with optional meeting fields `setup` and `teardown` in minutes and `fixed` such as `{"room":"Studio","start":"09:00"}`. Older app versions cannot import v2 files. An invalid import leaves the current scene intact. After a read error, select a UTF-8 file or edit the text. Edited schedules can still prompt on close because download requests cannot confirm a save. Schedules are recomputed from the inputs.

The UTF-8 CSV includes a BOM, attendee names, equipment and unscheduled meetings with reasons. The final columns include setup and teardown minutes, room-use times, fixed room and fixed start. Formula-like fields get a leading apostrophe. Review personal data before sharing.

ICS includes only scheduled meetings with title, room and floating local times for the session itself. Setup and teardown are excluded. The importing calendar uses its own local clock. Each export creates fresh UIDs, so importing twice may create duplicates. No invitations are sent.

Run `node --test` with Node.js 22 or later to check scheduling, search limits, validation and exports. Licensed under [MIT](LICENSE).
