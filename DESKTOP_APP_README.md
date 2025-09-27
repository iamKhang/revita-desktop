# 🏥 Desktop Counter App - Hướng dẫn sử dụng

## 📋 Tổng quan

**Desktop Counter App** là ứng dụng desktop được xây dựng với Electron và React, giúp quản lý hàng đợi bệnh nhân tại các quầy tiếp nhận trong bệnh viện.

## 🚀 Tính năng chính

### 🏢 Quầy Tiếp Nhận
- **Chọn quầy**: Hiển thị danh sách các quầy tiếp nhận có sẵn
- **Kết nối WebSocket**: Kết nối real-time với server để nhận thông báo
- **Quản lý hàng đợi**: Xem danh sách bệnh nhân đang chờ
- **Gọi bệnh nhân**: Gọi bệnh nhân tiếp theo trong hàng đợi
- **Bỏ qua bệnh nhân**: Bỏ qua bệnh nhân hiện tại nếu cần
- **Thông báo real-time**: Nhận thông báo khi có ticket mới

### 🩺 Phòng Khám (Đang phát triển)
- Quản lý bệnh nhân trong phòng khám
- Cập nhật trạng thái khám
- Hoàn thành khám bệnh

## 🛠️ Cài đặt và chạy

### Yêu cầu hệ thống
- Node.js 18+ 
- npm hoặc yarn
- Electron 37+

### Cài đặt dependencies
```bash
npm install
```

### Chạy ứng dụng
```bash
npm run start
```

### Build ứng dụng
```bash
npm run package
```

## 📱 Giao diện người dùng

### 1. Màn hình chọn chế độ
- **Quầy Tiếp Nhận**: Để quản lý hàng đợi tại quầy
- **Phòng Khám**: Để quản lý bệnh nhân trong phòng khám

### 2. Màn hình chọn quầy (Quầy Tiếp Nhận)
- Hiển thị danh sách các quầy tiếp nhận
- Thông tin quầy: Tên, mã quầy, vị trí
- Nút "Thử lại" nếu không tải được danh sách

### 3. Dashboard quầy
- **Bệnh nhân hiện tại**: Hiển thị thông tin bệnh nhân đang được phục vụ
- **Hàng đợi**: Danh sách bệnh nhân đang chờ
- **Trạng thái kết nối**: Hiển thị WebSocket connection status
- **Thông báo**: Popup thông báo real-time

## 🔧 Cấu hình API

### Base URL
```
http://localhost:3000
```

### WebSocket
```
ws://localhost:3000/counters
```

## 📡 API Endpoints

### Lấy danh sách quầy
```
GET /api/counter-assignment/counters
```

### Lấy bệnh nhân hiện tại
```
GET /api/counter-assignment/counters/{counterId}/current-patient
```

### Lấy hàng đợi
```
GET /api/counter-assignment/counters/{counterId}/queue
```

### Gọi bệnh nhân tiếp theo
```
POST /api/counter-assignment/next-patient/{counterId}
```

### Bỏ qua bệnh nhân hiện tại
```
POST /api/counter-assignment/skip-current/{counterId}
```

## 🔄 WebSocket Events

### Events gửi lên server
- `join_counter`: Tham gia quầy
- `leave_counter`: Rời khỏi quầy
- `ping`: Kiểm tra kết nối

### Events nhận từ server
- `joined_counter`: Xác nhận tham gia quầy
- `left_counter`: Xác nhận rời quầy
- `new_ticket`: Ticket mới được tạo
- `ticket_processed`: Ticket đã được xử lý
- `ticket_status`: Cập nhật trạng thái ticket
- `pong`: Phản hồi ping

## 🎨 Giao diện

### Màu sắc và theme
- **Primary**: Blue gradient (blue-50 to indigo-100)
- **Success**: Green (cho bệnh nhân hiện tại)
- **Warning**: Orange (cho nút bỏ qua)
- **Emergency**: Red (cho ưu tiên khẩn cấp)
- **VIP**: Purple (cho ưu tiên VIP)

### Responsive Design
- Desktop-first design
- Grid layout cho danh sách quầy
- Card-based UI components
- Smooth animations và transitions

## 🔍 Debug và Troubleshooting

### Console Logs
Ứng dụng sẽ log các thông tin quan trọng ra console:
- WebSocket connection status
- API calls và responses
- Event handling
- Error messages

### Common Issues

#### 1. Không thể kết nối WebSocket
- Kiểm tra server có đang chạy không
- Kiểm tra firewall settings
- Kiểm tra URL WebSocket

#### 2. Không tải được danh sách quầy
- Kiểm tra API server có hoạt động không
- Kiểm tra network connection
- Kiểm tra CORS settings

#### 3. WebSocket disconnect
- Ứng dụng sẽ tự động reconnect sau 3 giây
- Kiểm tra network stability

## 📝 Development Notes

### Project Structure
```
src/
├── components/          # React components
│   ├── ModeSelection.tsx
│   ├── CounterSelection.tsx
│   ├── CounterDashboard.tsx
│   └── ClinicDashboard.tsx
├── services/           # API và WebSocket services
│   ├── api.ts
│   └── websocket.ts
├── types/              # TypeScript type definitions
│   └── index.ts
├── app.tsx            # Main App component
└── index.css          # Global styles
```

### Key Dependencies
- **React 19**: UI framework
- **TypeScript**: Type safety
- **Tailwind CSS**: Styling
- **Socket.io-client**: WebSocket communication
- **Electron**: Desktop app framework

## 🚀 Future Enhancements

- [ ] Phòng khám dashboard hoàn chỉnh
- [ ] Offline mode support
- [ ] Multi-language support
- [ ] Sound notifications
- [ ] Print functionality
- [ ] Analytics và reporting
- [ ] User authentication
- [ ] Settings panel

## 📞 Support

Nếu gặp vấn đề, vui lòng kiểm tra:
1. Console logs để xem error details
2. Network tab để kiểm tra API calls
3. WebSocket connection status
4. Server logs nếu có quyền truy cập

---

**Desktop Counter App v1.0.0** - Hệ thống quản lý hàng đợi bệnh viện tự động 🏥



