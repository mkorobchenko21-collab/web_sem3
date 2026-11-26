// Framework: Vue 3 chosen for its lightweight CDN integration and intuitive template-based reactivity without build tools.

const API_URL = 'https://jsonplaceholder.typicode.com/todos?userId=3';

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
	emits: ['move-next'],
	template: `
		<article
			class="card"
			:class="{ done: column === 'Done' }"
			:data-status="column"
			@click="$emit('move-next', id)"
		>
			<h3>{{ title }}</h3>
		</article>
	`
};

// Root Vue application with reactive state management
const app = Vue.createApp({
	data() {
		return {
			// Reactive task collection
			tasks: [
				{ id: 1, title: 'Prepare API specification', column: 'To Do' },
				{ id: 2, title: 'Create database', column: 'To Do' },
				{ id: 3, title: 'Semantic board markup', column: 'In Progress' },
				{ id: 4, title: 'Initialize Git repository', column: 'Done' },
				{ id: 5, title: 'Configure editor and extensions', column: 'Done' }
			],
			newTaskTitle: '',
			newTaskColumn: 'To Do',
			isLoading: false,
			errorMessage: ''
		};
	},
	computed: {
		todoTasks() {
			return this.tasks.filter(task => task.column === 'To Do');
		},
		inProgressTasks() {
			return this.tasks.filter(task => task.column === 'In Progress');
		},
		doneTasks() {
			return this.tasks.filter(task => task.column === 'Done');
		},
		doneCount() {
			return this.doneTasks.length;
		}
	},
	methods: {
		// Move task to the next column in sequence
		moveNext(id) {
			const task = this.tasks.find(t => t.id === id);
			if (!task) return;

			if (task.column === 'To Do') {
				task.column = 'In Progress';
			} else if (task.column === 'In Progress') {
				task.column = 'Done';
			} else if (task.column === 'Done') {
				task.column = 'To Do';
			}
		},

		// Add new task to reactive state
		addTask() {
			const title = this.newTaskTitle.trim();
			if (title.length < 3) return;

			this.tasks.push({
				id: Date.now(),
				title,
				column: this.newTaskColumn
			});

			this.newTaskTitle = '';
			this.newTaskColumn = 'To Do';
		},

		// Fetch tasks from JSONPlaceholder API into reactive state
		async loadTasks() {
			this.isLoading = true;
			this.errorMessage = '';

			try {
				const response = await fetch(API_URL);
				if (!response.ok) {
					throw new Error(`HTTP error! status: ${response.status}`);
				}
				const data = await response.json();

				this.tasks = data.map(item => ({
					id: item.id,
					title: item.title,
					column: item.completed ? 'Done' : 'To Do'
				}));
			} catch (error) {
				this.errorMessage = 'The board could not be loaded. Please try again.';
				this.tasks = [];
				console.error(error);
			} finally {
				this.isLoading = false;
			}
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
