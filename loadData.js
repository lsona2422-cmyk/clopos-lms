const { pool } = require('./db');
require('dotenv').config();

const lessons = [
  {
    number: 1,
    title: "Introduction to Restaurant Business",
    description: "Learn the fundamentals of running a successful restaurant."
  },
  {
    number: 2,
    title: "Types of Food Service Establishments",
    description: "Understand different restaurant types and their characteristics."
  },
  {
    number: 3,
    title: "Organizational Structure",
    description: "Explore typical restaurant organizational hierarchies."
  },
  {
    number: 4,
    title: "A Typical Restaurant Day",
    description: "Walk through the daily operations of a restaurant."
  },
  {
    number: 5,
    title: "Financial Indicators",
    description: "Master key financial metrics in the restaurant industry."
  },
  {
    number: 6,
    title: "Inventory Management",
    description: "Learn effective inventory control techniques."
  },
  {
    number: 7,
    title: "Marketing and Customer Acquisition",
    description: "Strategies for attracting and retaining customers."
  },
  {
    number: 8,
    title: "Staff Management and Training",
    description: "Best practices for managing restaurant employees."
  },
  {
    number: 9,
    title: "Quality and Food Safety",
    description: "Ensuring quality standards and food safety compliance."
  },
  {
    number: 10,
    title: "Expansion and Scaling",
    description: "Growing your restaurant business successfully."
  }
];

function generateQuestions(lessonNumber) {
  const questions = [];

  // 30 multiple choice questions
  for (let i = 1; i <= 30; i++) {
    questions.push({
      number: i,
      text: `Multiple choice question ${i} for lesson ${lessonNumber}`,
      type: 'multiple_choice',
      options: ['Option A', 'Option B', 'Option C', 'Option D'],
      correctAnswer: 'Option A'
    });
  }

  // 20 open-ended questions
  for (let i = 31; i <= 50; i++) {
    questions.push({
      number: i,
      text: `Open-ended question ${i} for lesson ${lessonNumber}: Explain your understanding of this concept.`,
      type: 'open_ended',
      options: null,
      correctAnswer: null
    });
  }

  return questions;
}

async function loadData() {
  try {
    console.log('Loading lessons and questions...');

    for (const lesson of lessons) {
      // Insert lesson
      const lessonRes = await pool.query(
        'INSERT INTO lessons (lesson_number, title, description) VALUES ($1, $2, $3) RETURNING id',
        [lesson.number, lesson.title, lesson.description]
      );

      const lessonId = lessonRes.rows[0].id;
      const questions = generateQuestions(lesson.number);

      // Insert questions
      for (const q of questions) {
        await pool.query(
          'INSERT INTO questions (lesson_id, question_number, question_text, type, options, correct_answer) VALUES ($1, $2, $3, $4, $5, $6)',
          [
            lessonId,
            q.number,
            q.text,
            q.type,
            q.type === 'multiple_choice' ? JSON.stringify(q.options) : null,
            q.correctAnswer
          ]
        );
      }

      console.log(`✓ Loaded lesson ${lesson.number}: ${lesson.title}`);
    }

    console.log('\n✓ All data loaded successfully!');
    process.exit(0);
  } catch (error) {
    console.error('Error loading data:', error);
    process.exit(1);
  }
}

loadData();
