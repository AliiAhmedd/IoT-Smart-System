FROM node:20-bullseye

# Install SQLCipher + build tools
RUN apt-get update && apt-get install -y \
    sqlcipher libsqlcipher-dev \
    build-essential python3 make g++ \
 && rm -rf /var/lib/apt/lists/*

WORKDIR /app

COPY package*.json ./
RUN npm install

# Rebuild sqlite3 against SQLCipher
RUN npm rebuild sqlite3 --build-from-source \
    --sqlite_libname=sqlcipher \
    --sqlite=/usr

COPY . .

EXPOSE 3000

CMD ["node", "webserver.js"]
