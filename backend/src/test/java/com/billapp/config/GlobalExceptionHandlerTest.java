package com.billapp.config;

import org.junit.jupiter.api.Test;
import org.springframework.dao.DataAccessResourceFailureException;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.dao.QueryTimeoutException;
import org.springframework.http.ResponseEntity;
import org.springframework.jdbc.BadSqlGrammarException;
import org.springframework.web.method.annotation.ExceptionHandlerMethodResolver;

import java.lang.reflect.Method;
import java.sql.SQLException;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;

class GlobalExceptionHandlerTest {

    private final GlobalExceptionHandler handler = new GlobalExceptionHandler();
    // Resolves handlers the same way Spring MVC does (closest exception type wins).
    private final ExceptionHandlerMethodResolver resolver = new ExceptionHandlerMethodResolver(GlobalExceptionHandler.class);

    private ResponseEntity<?> handle(Exception ex) throws Exception {
        Method m = resolver.resolveMethod(ex);
        return (ResponseEntity<?>) m.invoke(handler, ex);
    }

    private static String message(ResponseEntity<?> r) {
        return ((GlobalExceptionHandler.ErrorResponse) r.getBody()).message();
    }

    @Test
    void integrityViolationIs409WithoutSqlDetails() throws Exception {
        ResponseEntity<?> r = handle(new DataIntegrityViolationException(
            "duplicate key value violates unique constraint \"bills_bill_number_key\""));
        assertEquals(409, r.getStatusCode().value());
        assertFalse(message(r).contains("bills_bill_number_key"));
    }

    @Test
    void connectionFailureIs503() throws Exception {
        assertEquals(503, handle(new DataAccessResourceFailureException("Connection refused")).getStatusCode().value());
    }

    @Test
    void timeoutIs503() throws Exception {
        assertEquals(503, handle(new QueryTimeoutException("timeout")).getStatusCode().value());
    }

    @Test
    void otherDatabaseErrorIs500WithoutSql() throws Exception {
        ResponseEntity<?> r = handle(new BadSqlGrammarException("query", "SELECT secret_column FROM users",
            new SQLException("column \"secret_column\" does not exist")));
        assertEquals(500, r.getStatusCode().value());
        assertFalse(message(r).contains("secret_column"));
    }

    @Test
    void expectedServiceErrorKeepsItsMessage() throws Exception {
        ResponseEntity<?> r = handle(new RuntimeException("Bill not found"));
        assertEquals(400, r.getStatusCode().value());
        assertEquals("Bill not found", message(r));
    }

    @Test
    void unexpectedRuntimeFailureIs500WithoutDetails() throws Exception {
        ResponseEntity<?> r = handle(new NullPointerException("Cannot invoke \"com.billapp.entity.Bill.getItems()\""));
        assertEquals(500, r.getStatusCode().value());
        assertFalse(message(r).contains("com.billapp"));
        assertEquals(500, handle(new java.util.NoSuchElementException("No value present")).getStatusCode().value());
    }

    @Test
    void unexpectedErrorIs500WithoutDetails() throws Exception {
        ResponseEntity<?> r = handle(new Exception("internal path /app/config"));
        assertEquals(500, r.getStatusCode().value());
        assertFalse(message(r).contains("/app/config"));
    }
}
