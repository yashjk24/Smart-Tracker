Smart Task Tracker

Smart Task Tracker is a full-stack task management application that allows users to create projects, manage tasks, update task status and priority, and use a Smart Intake (Fake AI) feature to automatically suggest task titles and priorities.
This project demonstrates frontend development using Next.js (TypeScript) and backend API development using FastAPI (Python).

Key Features

Create and manage Projects
Create, view, and update Tasks
Update task status (Todo, In-Progress, Done)
Update task priority (Low, Med, High)
Filter tasks by statusSmart Intake (Fake AI) to suggest task title and priority
Clean and lightweight full-stack setup

Tech Stack Used

Frontend
Framework: Next.js (App Router)
Language: TypeScript
Library: React
API Calls: Fetch API
Styling: Basic inline CSS
Environment Variable: NEXT_PUBLIC_API_BASE

Backend
Framework: FastAPI
Language: Python
Data Validation: Pydantic Schemas
API Style: RESTful APIs
AI Logic: Rule-based Fake AI


Project Structure (Sample)
project-root/
│
├── backend/
│   ├── main.py        # FastAPI application and API routes
│   ├── schemas.py    # Pydantic request/response models
│   └── __init__.py
│
├── frontend/
│   ├── layout.tsx    # Global layout
│   ├── page.tsx      # Main UI and frontend logic
│
└── README.md

Backend APIs
Project APIs
Method	Endpoint	Description
GET	/api/projects	Fetch all projects
POST	/api/projects	Create a new project

Task APIs
Method	Endpoint	Description
GET	/api/projects/{project_id}/tasks	Get tasks for a project
POST	/api/projects/{project_id}/tasks	Create a task
PATCH	/api/tasks/{task_id}	Update task status or priority


Smart Intake API (Fake AI)
Method	Endpoint	Description
POST	/api/ai/intake	Suggest task title and priority

Sample Request

{
  "input": "urgent: submit assignment today"
}


Sample Response

{
  "title": "Submit assignment",
  "priority": "High"
}

Application Flow
Frontend loads projects from backend
If no project exists, a default project is auto-created
User selects a project
Tasks are fetched and displayed

User can:
Create tasks
Update task status and priority
Filter tasks
Use Smart Intake to auto-fill task details

How to Run the Project Locally
▶ Backend Setup (FastAPI)
cd backend
python -m venv venv
source venv/bin/activate   # Windows: venv\Scripts\activate
pip install fastapi uvicorn
uvicorn main:app --reload


Backend runs at:

http://localhost:8000

▶ Frontend Setup (Next.js)
cd frontend
npm install
npm run dev


Frontend runs at:

http://localhost:3000

Environment Configuration
Create a .env.local file in the frontend folder:
NEXT_PUBLIC_API_BASE=http://localhost:8000

Error Handling

Proper HTTP status codes from backend
User-friendly error messages in frontend
Loading and busy states handled cleanly

Test Task Implementations
Built RESTful APIs using FastAPI (Python) to manage projects, tasks, and smart intake functionality.
Used Pydantic schemas for request/response validation and consistent data handling.
Implemented project and task management logic, including task creation, updates, and status-based filtering.
Developed a Smart Intake (Fake AI) feature using rule-based logic to suggest task titles and priorities.
Created the frontend using Next.js (TypeScript) and React hooks to manage UI state and user interactions.
Integrated frontend and backend using the Fetch API with environment-based configuration.
Added automated backend tests with pytest to validate API health and core workflows.
Implemented proper error handling, loading states, and input validation for a smooth user experience.


Design Decisions
REST-based API design for clarity
Fake AI logic to simulate real AI behavior
Lightweight UI to focus on functionality
Clear separation of frontend and backend

Future Enhancements
Database integration (SQLite / PostgreSQL)
Authentication and user accounts
Real AI/LLM integration
Task deadlines and reminders
Improved UI styling
