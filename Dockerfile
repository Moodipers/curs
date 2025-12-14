FROM node:20-alpine

WORKDIR /app

# Устанавливаем зависимости
COPY package*.json ./
RUN npm install --production

# Копируем приложение
COPY . .

ENV NODE_ENV=production
EXPOSE 3000

CMD ["node", "server.js"]
