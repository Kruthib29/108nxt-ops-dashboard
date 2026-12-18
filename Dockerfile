FROM eclipse-temurin:17-jdk AS build

WORKDIR /app
COPY . .
RUN chmod +x mvnw && ./mvnw clean package -DskipTests

FROM eclipse-temurin:17-jre AS runtime

WORKDIR /app
COPY --from=build /app/target/operations-dashboard-0.0.1-SNAPSHOT.jar /app/app.jar

EXPOSE 8080
ENV PORT=8080

ENTRYPOINT ["sh", "-c", "exec java -Dserver.port=${PORT:-8080} -jar /app/app.jar"]
