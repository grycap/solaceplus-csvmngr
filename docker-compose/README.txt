csv-validator/
├── .env
├── docker-compose.yml
├── db/
│   └── init.sql
├── keycloak/
│   └── realm-export.json
├── backend/          # FastAPI app (next step)
└── frontend/         # React app (next step)

docker compose up -d db keycloak mailpit
docker compose up --build
