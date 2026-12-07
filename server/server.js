// Local Express server for the Kanban board (lab 14).
const express = require('express');
const path = require('path');
const tasks = require('./data/tasks.json');

const app = express();
const PORT = Number(process.env.PORT) || 3000;
const ALLOWED_COLUMNS = ['todo', 'doing', 'done'];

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

// Update a task title or column in memory (optional lab variant extension).
app.patch('/api/tasks/:id', (req, res) => {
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

	if (title !== undefined) {
		task.title = title.trim();
	}

	if (column !== undefined) {
		task.column = column;
	}

	res.json(task);
});

// Return a JSON 404 response for unknown routes and API paths.
app.use((req, res) => {
	res.status(404).json({ error: 'Not found' });
});

app.listen(PORT, () => {
	console.log(`Kanban server running at http://localhost:${PORT}`);
});
