"use strict";

// Dummy controller for the runtime smoke test. The decorators are applied as
// plain functions because this file is not compiled by TypeScript - this is
// exactly what the compiled output of decorator syntax does at runtime.

const { apiController, GET } = require("ts-lambda-api");

class PingController {
    ping() {
        return {
            message: "pong",
            runtime: process.version
        };
    }
}

apiController("/smoke")(PingController);
GET("/ping")(PingController.prototype, "ping");

module.exports = { PingController };