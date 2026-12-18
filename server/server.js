// Local Express server for the Kanban board (lab 14).
const express = require('express');
const fs = require('fs/promises');
const path = require('path');
const TASKS_FILE = path.join(__dirname, 'data', 'tasks.json');
const tasks = require(TASKS_FILE);

const app = express();
const PORT = Number(process.env.PORT) || 3000;
const ALLOWED_COLUMNS = ['todo', 'doing', 'done'];
const CSP_HEADER = [
	"default-src 'self'",
	"script-src 'self' https://unpkg.com 'unsafe-eval'",
	"style-src 'self' https://fonts.googleapis.com",
	"font-src 'self' https://fonts.gstatic.com",
	"img-src 'self' data:",
	"connect-src 'self'",
	"object-src 'none'",
	"base-uri 'self'",
	"frame-ancestors 'none'"
].join('; ');

// Apply baseline security headers to all responses.
app.use((req, res, next) => {
	res.setHeader('X-Content-Type-Options', 'nosniff');
	res.setHeader('Content-Security-Policy', CSP_HEADER);
	next();
});

app.use(express.json());
app.use(express.static(path.join(__dirname, '..', 'kanban')));

// Return the full local task list as JSON.
app.get('/api/tasks', (req, res) => {
	res.json(tasks);
});

// Return one task by id or a JSON 404 response.
app.get('/api/tasks/:id', (req, res) => {
	const task = tasks.find(item => String(item.id) === req.params.id);

	if (!task) {
		return res.status(404).json({ error: 'Task not found' });
	}

	res.json(task);
});

// Update a task title or column and persist the updated list to tasks.json.
app.patch('/api/tasks/:id', async (req, res) => {
	const task = tasks.find(item => String(item.id) === req.params.id);

	if (!task) {
		return res.status(404).json({ error: 'Task not found' });
	}

	const { title, column } = req.body || {};

	if (column !== undefined && !ALLOWED_COLUMNS.includes(column)) {
		return res.status(400).json({ error: 'Column must be todo, doing, or done' });
	}

	if (title !== undefined && (typeof title !== 'string' || title.trim().length < 3)) {
		return res.status(400).json({ error: 'Title must contain at least 3 characters' });
	}

	const previousTitle = task.title;
	const previousColumn = task.column;

	if (title !== undefined) {
		task.title = title.trim();
	}

	if (column !== undefined) {
		task.column = column;
	}

	try {
		await fs.writeFile(TASKS_FILE, `${JSON.stringify(tasks, null, '\t')}\n`, 'utf8');
		res.json(task);
	} catch (error) {
		task.title = previousTitle;
		task.column = previousColumn;
		console.error('Could not save tasks.json:', error);
		res.status(500).json({ error: 'Failed to save tasks' });
	}
});

// Return a JSON 404 response for unknown routes and API paths.
app.use((req, res) => {
	res.status(404).json({ error: 'Not found' });
});

app.listen(PORT, () => {
	console.log(`Kanban server running at http://localhost:${PORT}`);
});
