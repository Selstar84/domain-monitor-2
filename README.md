# 🌐 Domain Monitor

A powerful domain name monitoring application that continuously tracks domain availability and sends real-time notifications when domains become available for registration.

## ✨ Features

- **Continuous Monitoring**: Automated daily checks of all your domains
- **Unlimited Domains**: Add as many domains as you want to monitor
- **Bulk Import**: Import multiple domains at once via CSV or plain text
- **Real-time Notifications**: Browser notifications when domains become available
- **Hybrid API Approach**: Uses APILayer WHOIS API (3,000 free requests/month) with whoiser fallback for unlimited checks
- **Modern UI**: Beautiful dark theme with glassmorphism effects and smooth animations
- **Cloud Ready**: Designed for deployment on Railway, Render, Heroku, or any Node.js hosting platform
- **Database Support**: SQLite for local development, PostgreSQL for production

## 🚀 Quick Start

### Prerequisites

- Node.js 16+ installed
- (Optional) APILayer API key for enhanced checking

### Installation

1. **Clone or download this repository**

2. **Install dependencies**
   ```bash
   npm install
   ```

3. **Configure environment variables**
   
   Copy `.env.example` to `.env`:
   ```bash
   cp .env.example .env
   ```

   Edit `.env` and add your APILayer API key (optional but recommended):
   ```env
   APILAYER_API_KEY=your_api_key_here
   ```

   Get a free API key at: https://apilayer.com/marketplace/whois-api

4. **Start the application**
   ```bash
   npm start
   ```

5. **Open your browser**
   
   Navigate to: http://localhost:3000

## 📖 Usage

### Adding Domains

**Single Domain:**
1. Click "Add Domain" button
2. Enter the domain name (e.g., `example.com`)
3. Click "Add Domain"

**Bulk Import:**
1. Click "Bulk Import" button
2. Enter domains one per line in the text area
3. Click "Import Domains"

### Monitoring

- **Automatic Checks**: Domains are checked daily at 2 AM (configurable in `.env`)
- **Manual Check**: Click "Check Now" to trigger an immediate check of all domains
- **Individual Check**: Click the 🔍 icon next to any domain to check it immediately

### Notifications

- **Browser Notifications**: Enable browser notifications when prompted
- **Real-time Updates**: The UI updates automatically when domain statuses change
- **Toast Notifications**: In-app notifications appear for all important events

## ⚙️ Configuration

### Environment Variables

| Variable | Description | Default |
|----------|-------------|---------|
| `PORT` | Server port | `3000` |
| `NODE_ENV` | Environment (development/production) | `development` |
| `DB_TYPE` | Database type (sqlite/postgres) | `sqlite` |
| `DB_PATH` | SQLite database path | `./domains.db` |
| `DATABASE_URL` | PostgreSQL connection string | - |
| `APILAYER_API_KEY` | APILayer WHOIS API key | - |
| `CHECK_SCHEDULE` | Cron expression for checks | `0 2 * * *` |
| `ENABLE_NOTIFICATIONS` | Enable notifications | `true` |

### Check Schedule

The `CHECK_SCHEDULE` uses cron syntax:
- `0 2 * * *` - Every day at 2 AM (default)
- `0 */6 * * *` - Every 6 hours
- `0 0 * * 0` - Every Sunday at midnight

## 🌩️ Cloud Deployment

### Railway

1. Create a new project on Railway
2. Connect your repository
3. Add environment variables in Railway dashboard
4. Add PostgreSQL database from Railway marketplace
5. Deploy!

### Render

1. Create a new Web Service
2. Connect your repository
3. Set build command: `npm install`
4. Set start command: `npm start`
5. Add environment variables
6. Add PostgreSQL database
7. Deploy!

### Heroku

1. Create a new Heroku app
2. Add Heroku Postgres add-on
3. Set environment variables:
   ```bash
   heroku config:set APILAYER_API_KEY=your_key
   heroku config:set DB_TYPE=postgres
   ```
4. Deploy:
   ```bash
   git push heroku main
   ```

## 🔧 API Endpoints

| Method | Endpoint | Description |
|--------|----------|-------------|
| GET | `/api/domains` | Get all domains |
| POST | `/api/domains` | Add a single domain |
| POST | `/api/domains/bulk` | Bulk import domains |
| DELETE | `/api/domains/:id` | Delete a domain |
| POST | `/api/domains/:id/check` | Check a single domain |
| POST | `/api/check-now` | Trigger check for all domains |
| GET | `/api/stats` | Get API usage statistics |
| GET | `/api/health` | Health check |
| GET | `/api/notifications/stream` | SSE notification stream |

## 🎨 Technology Stack

**Backend:**
- Node.js + Express
- SQLite / PostgreSQL
- node-cron (scheduling)
- axios (HTTP client)
- whoiser (WHOIS library)

**Frontend:**
- Vanilla JavaScript
- Modern CSS with custom properties
- Server-Sent Events (SSE)
- Web Notifications API

## 📊 API Limits

- **APILayer Free Tier**: 3,000 requests/month (~100 domains with daily checks)
- **Whoiser Fallback**: Unlimited (direct WHOIS queries)
- The app automatically uses whoiser when APILayer limit is reached

## 🐛 Troubleshooting

**Domains not checking:**
- Verify the scheduler is running (check console logs)
- Ensure domains are in valid format (e.g., `example.com`)
- Check API key is configured correctly

**Notifications not working:**
- Enable browser notifications when prompted
- Check that the notification stream is connected (see browser console)
- Ensure `ENABLE_NOTIFICATIONS=true` in `.env`

**Database errors:**
- For SQLite: Ensure write permissions in the app directory
- For PostgreSQL: Verify `DATABASE_URL` is correct

## 📝 License

MIT License - feel free to use this project for any purpose!

## 🤝 Contributing

Contributions are welcome! Feel free to open issues or submit pull requests.

## ⚡ Performance Tips

1. **API Key**: Use APILayer API key for faster, more reliable checks
2. **Schedule**: Adjust check schedule based on your needs
3. **Database**: Use PostgreSQL for production deployments
4. **Monitoring**: Keep the browser tab open to receive real-time notifications

## 🔒 Security Notes

- Never commit your `.env` file with real API keys
- Use environment variables for all sensitive configuration
- Enable HTTPS in production deployments
- Regularly update dependencies

---

Built with ❤️ for domain hunters and digital entrepreneurs
