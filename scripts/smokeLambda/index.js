"use strict";

// Dummy Lambda function used by the runtime smoke test
// (scripts/smokeLambda/runSmokeTest.sh). It is packed, installed and invoked
// inside the official AWS Lambda Node.js runtime container exactly like a
// real consumer's function would be.

const path = require("path");

const { ApiLambdaApp } = require("ts-lambda-api");

const controllersPath = [path.join(__dirname, "controllers")];

const app = new ApiLambdaApp(controllersPath);

exports.handler = app.createHandler();