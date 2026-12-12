# Ma Sói Online

Cần Node.js 18 trở lên. Không cần `npm install`.

```bash
node server.js            # mở http://localhost:3000
PORT=8080 node server.js  # đổi cổng
```

Thử một mình: mở 6 tab, mỗi tab đặt một tên.

**Avt:** chọn con vật có sẵn hoặc bấm 📷 để tải ảnh (tự thu nhỏ còn 64×64). Chọn trước khi vào phòng.

Đầu ván hiện thẻ vai (chạm vào "Vai: …" để xem lại). Hết ván hiện bảng tổng kết diễn biến và vai của mọi người.

**Kick:** chủ phòng kick được bất kỳ ai ở phòng chờ hoặc khi hết ván. Giữa ván chỉ kick được người mất kết nối.
Chủ phòng mất kết nối hơn 30 giây thì quyền được chuyển cho người khác.

## Chơi với bạn bè
- **Cùng Wi-Fi:** bạn bè mở `http://<IP-máy-bạn>:3000`.
- **Khác mạng:** đưa mã lên GitHub rồi tạo **Web Service** trên Render
  (Build: `npm install`, Start: `node server.js`).
  Không dùng Cloudflare Quick Tunnel (`trycloudflare.com`) vì nó không hỗ trợ Server-Sent Events mà game này cần.

Chỉ chạy **một** tiến trình máy chủ. Dữ liệu nằm trong bộ nhớ, khởi động lại là mất các phòng.

## Luật đang áp dụng
| Số người | Sói | Tiên tri, Bảo vệ, Phù thủy, Thợ săn | Già làng | Thần tình yêu | Dân làng |
|---|---|---|---|---|---|
| 6 | 1 | mỗi vai 1 | | | 1 |
| 7 | 2 | mỗi vai 1 | | | 1 |
| 8 | 2 | mỗi vai 1 | 1 | | 1 |
| 9 | 2 | mỗi vai 1 | 1 | 1 | 1 |
| 10 | 3 | mỗi vai 1 | 1 | 1 | 1 |

- Già làng chịu được 1 lần Sói cắn. Bị treo cổ thì phe dân mất hết kỹ năng; chết vì độc hoặc bị bắn thì không phạt.
- Thần tình yêu ghép đôi trong đêm đầu. Một người chết thì người kia chết theo, hai người không được bỏ phiếu nhau.
  Không có phe cặp đôi.
- Bảo vệ được tự bảo vệ, không được bảo vệ một người hai đêm liền.
- Sói chọn khác nhau: lấy người nhiều phiếu nhất, hòa thì ngẫu nhiên.
- Phù thủy có 1 bình cứu và 1 bình độc, được tự cứu, được dùng cả hai trong một đêm
  (bấm **Cứu** trước hoặc **Đầu độc** trước đều được, xong bấm **Xong**).
- Thợ săn bị đầu độc thì không được bắn.
- Số phiếu hiện trực tiếp, hết lượt công bố ai bầu ai; hòa hoặc đa số "Bỏ qua" thì không ai chết.
- Người chết không lộ vai cho đến hết ván, và chỉ chat được với người chết khác.
- Sói thắng khi số Sói bằng hoặc nhiều hơn số người còn lại.

## Sửa ở đâu
- `game.js`: luật, thời gian (`SECONDS`), bộ vai (`ROLE_SETS`).
- `server.js`: phòng và kết nối.
- `public/index.html`: giao diện.
