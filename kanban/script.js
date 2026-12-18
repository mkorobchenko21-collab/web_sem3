// Framework: Vue 3 chosen for its lightweight CDN integration and intuitive template-based reactivity without build tools.

// Local tasks API endpoint
const API_URL = '/api/tasks';

const DB_NAME = 'KanbanDB';
const DB_VERSION = 1;
const STORE_NAME = 'cards';
const LOCAL_STORAGE_KEY = 'kanbanCards';
const MIGRATION_KEY = 'kanbanMigrated';

const INITIAL_TASKS = [
	{ id: 1, title: 'Prepare API specification', column: 'todo' },
	{ id: 2, title: 'Create database', column: 'todo' },
	{ id: 3, title: 'Semantic board markup', column: 'doing' },
	{ id: 4, title: 'Initialize Git repository', column: 'done' },
	{ id: 5, title: 'Configure editor and extensions', column: 'done' }
];

// Read legacy cards from localStorage and recover from corrupted JSON.
// This is only used for the one-time migration into IndexedDB.
function loadFromLocalStorage() {
	try {
		const raw = localStorage.getItem(LOCAL_STORAGE_KEY);
		if (!raw) return [];
		const parsed = JSON.parse(raw);
		return Array.isArray(parsed) ? parsed : [];
	} catch (error) {
		console.error('Could not read cards from localStorage:', error);
		return [];
	}
}

// Open the IndexedDB database and create the cards store when needed.
function openDB() {
	return new Promise((resolve, reject) => {
		const request = indexedDB.open(DB_NAME, DB_VERSION);

		request.onupgradeneeded = (event) => {
			const db = event.target.result;
			if (!db.objectStoreNames.contains(STORE_NAME)) {
				db.createObjectStore(STORE_NAME, { keyPath: 'id' });
			}
		};

		request.onsuccess = () => resolve(request.result);
		request.onerror = () => reject(request.error);
	});
}

// Create or update a card in IndexedDB.
async function putCard(card) {
	const db = await openDB();

	return new Promise((resolve, reject) => {
		const tx = db.transaction(STORE_NAME, 'readwrite');
		tx.objectStore(STORE_NAME).put(card);
		tx.oncomplete = () => resolve();
		tx.onerror = () => reject(tx.error);
	});
}

// Read all cards from IndexedDB.
async function getAllCards() {
	const db = await openDB();

	return new Promise((resolve, reject) => {
		const tx = db.transaction(STORE_NAME, 'readonly');
		const request = tx.objectStore(STORE_NAME).getAll();
		request.onsuccess = () => resolve(request.result);
		request.onerror = () => reject(request.error);
	});
}

// Delete a card from IndexedDB by id.
async function deleteCard(id) {
	const db = await openDB();

	return new Promise((resolve, reject) => {
		const tx = db.transaction(STORE_NAME, 'readwrite');
		tx.objectStore(STORE_NAME).delete(id);
		tx.oncomplete = () => resolve();
		tx.onerror = () => reject(tx.error);
	});
}

// Replace the whole store, used when seeding the board from the API.
async function replaceAllCards(cards) {
	const db = await openDB();

	return new Promise((resolve, reject) => {
		const tx = db.transaction(STORE_NAME, 'readwrite');
		const store = tx.objectStore(STORE_NAME);
		store.clear();
		cards.forEach(card => store.put(card));
		tx.oncomplete = () => resolve();
		tx.onerror = () => reject(tx.error);
	});
}

// Convert legacy column labels to the variant 11 values.
function normalizeColumn(column) {
	const value = String(column).toLowerCase();
	if (value === 'in progress' || value === 'doing') return 'doing';
	if (value === 'done') return 'done';
	return 'todo';
}

// Move localStorage cards into IndexedDB once, then remove the legacy copy.
// Keeping task titles only in IndexedDB avoids a second plaintext copy that
// any script on the page could read and that would never expire.
async function migrateLocalStorage() {
	try {
		if (localStorage.getItem(MIGRATION_KEY) === 'true') {
			localStorage.removeItem(LOCAL_STORAGE_KEY);
			return;
		}

		const legacyCards = loadFromLocalStorage();
		const existingCards = await getAllCards();

		if (existingCards.length === 0 && legacyCards.length > 0) {
			for (const card of legacyCards) {
				await putCard({ ...card, column: normalizeColumn(card.column) });
			}
		}

		localStorage.removeItem(LOCAL_STORAGE_KEY);
		localStorage.setItem(MIGRATION_KEY, 'true');
	} catch (error) {
		console.error('Could not migrate localStorage data:', error);
	}
}

// TaskCard component receiving data via props and emitting events to parent
const TaskCard = {
	name: 'TaskCard',
	props: {
		id: {
			type: [Number, String],
			required: true
		},
		title: {
			type: String,
			required: true
		},
		column: {
			type: String,
			required: true
		}
	},
	emits: ['move-next', 'delete'],
	methods: {
		handleCardClick(event) {
			if (event.target.closest('a[data-link]')) return;
			this.$emit('move-next', this.id);
		}
	},
	template: `
		<article
			class="card"
			:class="{ done: column === 'done' }"
			:data-status="column"
			@click="handleCardClick"
		>
			<button
				class="card-delete"
				type="button"
				aria-label="Delete task"
				@click.stop="$emit('delete', id)"
			>&times;</button>
			<h3>{{ title }}</h3>
			<a :href="'#/card/' + id" data-link>Details</a>
		</article>
	`
};

// Root Vue application with reactive state management
// Hash route patterns share the board's reactive task data and views.
const routes = [
	{ path: '/', view: 'board' },
	{ path: '/column/:column', view: 'column' },
	{ path: '/card/:id', view: 'card' }
];

function matchRoute(path) {
	const pathParts = path.split('/').filter(Boolean);

	for (const route of routes) {
		const routeParts = route.path.split('/').filter(Boolean);
		if (routeParts.length !== pathParts.length) continue;

		const params = {};
		const isMatch = routeParts.every((part, index) => {
			if (part.startsWith(':')) {
				params[part.slice(1)] = decodeURIComponent(pathParts[index]);
				return true;
			}
			return part === pathParts[index];
		});

		if (isMatch) return { view: route.view, params };
	}

	return null;
}

const app = Vue.createApp({
	data() {
		return {
			// Reactive task collection loaded from IndexedDB
			tasks: [],
			pageView: 'board',
			selectedColumn: '',
			selectedTaskId: '',
			columnLabels: { todo: 'To Do', doing: 'In Progress', done: 'Done' },
			newTaskTitle: '',
			newTaskColumn: 'todo',
			isLoading: true,
			errorMessage: '',
			highlightedColumn: '',
			highlightTimeout: null
		};
	},
	computed: {
		selectedColumnTasks() {
			return this.tasks.filter(task => task.column === this.selectedColumn);
		},
		selectedTask() {
			return this.tasks.find(task => String(task.id) === this.selectedTaskId);
		},
		todoTasks() {
			return this.tasks.filter(task => task.column === 'todo');
		},
		inProgressTasks() {
			return this.tasks.filter(task => task.column === 'doing');
		},
		doneTasks() {
			return this.tasks.filter(task => task.column === 'done');
		},
		doneCount() {
			return this.doneTasks.length;
		}
	},
	created() {
		this.renderRoute();
		window.addEventListener('hashchange', this.renderRoute);
		document.addEventListener('click', this.handleDataLink);
	},
	beforeUnmount() {
		clearTimeout(this.highlightTimeout);
		window.removeEventListener('hashchange', this.renderRoute);
		document.removeEventListener('click', this.handleDataLink);
	},
	methods: {
		handleDataLink(event) {
			if (!(event.target instanceof Element)) return;
			const link = event.target.closest('a[data-link]');
			if (!link) return;
			event.preventDefault();
			if (window.location.hash === link.getAttribute('href')) {
				this.renderRoute();
			} else {
				window.location.hash = link.getAttribute('href');
			}
		},

		// Load the board from IndexedDB, migrating legacy data when needed.
		async loadTasks() {
			this.isLoading = true;
			this.errorMessage = '';

			try {
				await migrateLocalStorage();
				let cards = await getAllCards();

				if (cards.length === 0) {
					cards = await this.seedCards();
				}

				this.tasks = cards;
			} catch (error) {
				this.errorMessage = 'The board could not be loaded. Please try again.';
				console.error(error);
			} finally {
				this.isLoading = false;
			}
		},

		// Seed the store from the local API on the first run.
		async seedCards() {
			try {
				const response = await fetch(API_URL);
				if (!response.ok) {
					throw new Error(`HTTP error! status: ${response.status}`);
				}
				const data = await response.json();
				const cards = data.map(item => ({
					id: item.id,
					title: item.title,
					column: normalizeColumn(item.column ?? (item.completed ? 'done' : 'todo'))
				}));

				await replaceAllCards(cards);
				return cards;
			} catch (error) {
				console.error('Could not load tasks from the local API, using sample cards:', error);
				this.errorMessage = 'Local tasks are unavailable. Sample cards loaded.';
				await replaceAllCards(INITIAL_TASKS);
				return INITIAL_TASKS;
			}
		},

		// Re-read the store so the UI always reflects persisted data.
		async refreshTasks() {
			this.tasks = await getAllCards();
		},

		// Briefly highlight the destination after a card changes columns.
		highlightTargetColumn(column) {
			this.highlightedColumn = column;
			clearTimeout(this.highlightTimeout);
			this.highlightTimeout = setTimeout(() => {
				this.highlightedColumn = '';
			}, 700);
		},

		// Move task to the next column, persist locally, and sync via PATCH with offline fallback.
		async moveNext(id) {
			const task = this.tasks.find(t => t.id === id);
			if (!task) return;

			const nextColumn = task.column === 'todo'
				? 'doing'
				: task.column === 'doing'
					? 'done'
					: 'todo';

			this.errorMessage = '';

			try {
				await putCard({ ...task, column: nextColumn });
				this.highlightTargetColumn(nextColumn);
				await this.refreshTasks();
			} catch (error) {
				this.errorMessage = 'Could not move the task. Please try again.';
				console.error(error);
				return;
			}

			try {
				const response = await fetch(`${API_URL}/${encodeURIComponent(id)}`, {
					method: 'PATCH',
					headers: { 'Content-Type': 'application/json' },
					body: JSON.stringify({ column: nextColumn })
				});

				if (!response.ok && response.status !== 404) {
					throw new Error(`HTTP error! status: ${response.status}`);
				}
			} catch (error) {
				console.error('Could not sync card move with the local API:', error);
				this.errorMessage = 'Server is unavailable. Card move saved locally.';
			}
		},

		// Add new task to IndexedDB and reactive state.
		async addTask() {
			const title = this.newTaskTitle.trim();
			if (title.length < 3) return;

			const card = {
				id: Date.now(),
				title,
				column: this.newTaskColumn
			};

			try {
				await putCard(card);
				await this.refreshTasks();
				this.newTaskTitle = '';
				this.newTaskColumn = 'todo';
			} catch (error) {
				this.errorMessage = 'Could not add the task. Please try again.';
				console.error(error);
			}
		},

		// Delete a task from IndexedDB and reactive state.
		async deleteTask(id) {
			try {
				await deleteCard(id);
				await this.refreshTasks();
				if (this.pageView === 'card' && this.selectedTaskId === String(id)) {
					window.location.hash = '#/';
				}
			} catch (error) {
				this.errorMessage = 'Could not delete the task. Please try again.';
				console.error(error);
			}
		},

		// Render the hash route using the same reactive task collection.
		renderRoute() {
			const path = window.location.hash.slice(1) || '/';
			const match = matchRoute(path);
			if (!match) {
				this.pageView = 'not-found';
				return;
			}

			if (match.view === 'column' && !Object.hasOwn(this.columnLabels, match.params.column)) {
				this.pageView = 'not-found';
				return;
			}

			this.pageView = match.view;
			this.selectedColumn = match.params.column || '';
			this.selectedTaskId = match.params.id || '';
		}
	},
	mounted() {
		this.loadTasks();
	}
});

// Register component and mount Vue application
app.component('task-card', TaskCard);
app.mount('#app');

// Legacy imperative DOM render function from Lab 7 replaced by Vue declarative component rendering
/*
function renderTasks(taskList) {
	todoList.innerHTML = '';
	inProgressList.innerHTML = '';
	doneList.innerHTML = '';

	taskList.forEach((task, index) => {
		const card = document.createElement('article');
		card.classList.add('card');
		card.dataset.status = task.status;
		card.dataset.index = index;

		if (isDone(task)) {
			card.classList.add('done');
		}

		const title = document.createElement('h3');
		title.textContent = task.title;
		card.append(title);

		if (task.status === 'To Do') {
			todoList.append(card);
		} else if (task.status === 'In Progress') {
			inProgressList.append(card);
		} else if (task.status === 'Done') {
			doneList.append(card);
		}
	});
}
*/
