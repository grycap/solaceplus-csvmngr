eval $(minikube docker-env)
docker build -t solaceplus-backend:latest ./backend
docker build -t solaceplus-frontend:latest ./frontend
