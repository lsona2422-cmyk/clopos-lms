# CLOPOS LMS Platform

A full-featured Learning Management System built with Express.js, Node.js, and PostgreSQL.

## Features

- **User Authentication**: Registration with email verification and password-based login
- **Two User Roles**: 
  - Owner/Teacher: Full access to all tests and student results
  - Student: Access to lessons and tests assigned to them
- **10 Comprehensive Lessons**: Each with 50-question tests (30 multiple choice + 20 open-ended)
- **Test Management**: Students take tests, owners review and grade
- **Email Integration**: Verification codes sent via SMTP
- **Database**: PostgreSQL with optimized schema
- **Responsive Design**: Clean, modern UI with CLOPOS branding

## Prerequisites

- Node.js (v14+)
- PostgreSQL (local or cloud)
- npm or yarn

## Installation

1. Clone the repository
```bash
git clone https://github.com/iskandar-me/video.git
cd video
```

2. Install dependencies
```bash
npm install
```

3. Configure environment variables
Create a `.env` file in the root directory:
```
DATABASE_URL=postgresql://user:password@localhost:5432/clopos_lms
JWT_SECRET=your_secret_key
PORT=3000
NODE_ENV=development

SMTP_HOST=smtp.gmail.com
SMTP_PORT=587
SMTP_USER=your_email@gmail.com
SMTP_PASS=your_app_password

OWNER_EMAIL=w2xbbw2mdy@privaterelay.appleid.com
OWNER_PASSWORD=CloposAdmin2024
```

4. Start the server
```bash
npm start
```

The application will be available at `http://localhost:3000`

## Loading Test Data

To load the lesson and question data into the database:

```bash
node loadData.js
```

This creates 10 lessons with 50 questions each (30 multiple choice + 20 open-ended).

## Default Credentials

**Owner Account:**
- Email: w2xbbw2mdy@privaterelay.appleid.com
- Password: CloposAdmin2024

**Test Student Accounts:**
- Email: student1@test.com | Password: student123
- Email: student2@test.com | Password: student123

## Project Structure

```
├── server.js              # Express server and API routes
├── db.js                  # Database configuration
├── loadData.js            # Data loading script
├── package.json           # Dependencies
├── .env                   # Environment configuration
└── public/
    ├── index.html         # Login/Register page
    ├── dashboard.html     # Student dashboard
    ├── test.html          # Test-taking interface
    └── owner-dashboard.html # Owner/Teacher dashboard
```

## API Endpoints

### Authentication
- `POST /api/register` - Register new user
- `POST /api/verify-code` - Verify email code and complete registration
- `POST /api/login` - Login user

### Lessons & Questions
- `GET /api/lessons` - Get all available lessons
- `GET /api/lessons/:id` - Get lesson details
- `GET /api/lessons/:lessonId/questions` - Get questions for a lesson

### Test Results
- `POST /api/test-results` - Submit test answers
- `GET /api/test-results/:lessonId` - Get student's test result

### Owner/Teacher Only
- `GET /api/owner/students` - Get all students
- `GET /api/owner/results/:studentId` - Get student's results
- `POST /api/owner/evaluate` - Grade open-ended questions

## Deployment

### Render.com (Recommended)

1. Push code to GitHub
2. Create new Web Service on Render
3. Connect your GitHub repository
4. Add environment variables in Render dashboard
5. Add PostgreSQL database (or use external)
6. Deploy

### Railway.app

1. Connect GitHub repository
2. Add PostgreSQL plugin
3. Set environment variables
4. Deploy

### Local Development

```bash
# Start PostgreSQL
psql

# Create database
CREATE DATABASE clopos_lms;

# Install dependencies
npm install

# Load test data
node loadData.js

# Start server
npm start
```

## Color Scheme

- Primary Blue: #0066CC
- Dark Blue: #004499
- Light Blue: #E8F0FF
- White: #FFFFFF
- Gray: #F5F5F5

## Security Notes

- Passwords are hashed using bcrypt
- JWT tokens for authentication
- Verification codes expire after 5 minutes
- Email codes sent via SMTP (not stored in production)
- Role-based access control implemented

## Future Enhancements

- Video lesson uploads
- Discussion forums
- Progress tracking with percentages
- Certificates on completion
- Advanced reporting and analytics
- Mobile app integration
- Real-time notifications

## Support

For issues or questions, please open an issue on GitHub.

## License

ISC
