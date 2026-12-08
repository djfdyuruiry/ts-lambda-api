import type { APIGatewayProxyEventV2 } from "aws-lambda"
import { ReplaceOperation } from "fast-json-patch"
import { readFileSync, statSync as statFileSync, writeFileSync } from "fs"
import { METHODS } from "lambda-api"
import { sync as calculateFileMd5Sync } from "md5-file"
import { join as joinPath } from "path"
import { openSync as openTempFileSync } from "temp"

import { ApiLambdaApp, ApiResponse, JsonPatch, RequestBuilder } from "../../dist/ts-lambda-api"

import { TestBase } from "./TestBase"
import { Person } from "./test-components/model/Person"

const TEST_FILE_PATH = joinPath(__dirname, "../test.pdf")
const TEST_FILE_SIZE = 19605
const TEST_FILE_MD5 = "bb0cf6ccd0fe8e18e0a14e8028709abe"

function createApiGatewayV2Event(rawPath: string, queryStringParameters?: Record<string, string>): APIGatewayProxyEventV2 {
    return {
        version: "2.0",
        routeKey: "$default",
        rawPath,
        rawQueryString: "",
        headers: {},
        queryStringParameters,
        requestContext: {
            accountId: "123456789012",
            apiId: "api-id",
            domainName: "example.com",
            domainPrefix: "example",
            http: {
                method: "GET",
                path: rawPath,
                protocol: "HTTP/1.1",
                sourceIp: "127.0.0.1",
                userAgent: "jest"
            },
            requestId: "request-id",
            routeKey: "$default",
            stage: "$default",
            time: "16/Mar/2026:00:00:00 +0000",
            timeEpoch: 0
        },
        isBase64Encoded: false
    }
}

describe("ApiAcceptanceTests", () => {
    let test: TestBase

    beforeEach(() => {
        test = new TestBase()
        test.setup()
    })

    describe.each([
        ["/test/"],
        ["/test/no-root-path"],
        ["/test/response-model"],
        ["/test/injected-response-model"]
    ])("when_request_made_for_decorator_route_then_app_returns_http_status_200_ok(%s)", (path) => {
        it("returns 200", async () => {
            const response = await test.sendRequest(
                RequestBuilder.get(path).build()
            )

            expect(response.statusCode).toEqual(200)
        })
    })

    describe.each([
        ["POST", "/test/methods/post"],
        ["POST", "/test/methods/post-raw"],
        ["PUT", "/test/methods/put"]
    ])("when_request_with_body_made_for_decorator_route_then_app_passes_body_to_endpoint_and_returns_http_status_200_ok(%s, %s)", (method, path) => {
        it("passes body and returns 200", async () => {
            const requestBody: Person = {
                name: "ezra",
                age: 23
            }

            const response = await test.sendRequest(
                RequestBuilder.do(method as METHODS, path)
                    .body(JSON.stringify(requestBody))
                    .build()
            )

            expect(response.statusCode).toEqual(200)

            let body = response.body

            if (response.isBase64Encoded) {
                body = Buffer.from(response.body, 'base64').toString('utf8')
            }

            expect(JSON.parse(body)).toEqual(requestBody)
        })
    })

    it("when_request_with_binary_body_made_for_decorator_route_then_app_passes_raw_body_to_endpoint_and_returns_http_status_200_ok", async () => {
        let response: ApiResponse
        const fileContent = readFileSync(TEST_FILE_PATH)

        response = await test.sendRequest(
            RequestBuilder.post("/test/methods/post-raw")
                .binaryBody(fileContent)
                .build()
        )

        expect(response.statusCode).toEqual(200)
        expect(response.isBase64Encoded).toBe(true)

        const outputFile = openTempFileSync()

        writeFileSync(outputFile.path, Buffer.from(response.body, "base64"))

        expect(
            statFileSync(outputFile.path).size
        ).toBe(
            TEST_FILE_SIZE
        )

        expect(
            calculateFileMd5Sync(outputFile.path)
        ).toBe(
            TEST_FILE_MD5
        )
    })


    it("when_delete_request_made_then_app_returns_http_status_204_no_content", async () => {
        const response = await test.sendRequest(
            RequestBuilder.delete("/test/methods/delete").build()
        )

        expect(response.statusCode).toEqual(204)
    })

    it("when_patch_request_made_then_app_endpoint_applies_json_patch", async () => {
        const replaceOp: ReplaceOperation<string> = {
            op: "replace",
            path: "/name",
            value: "I patched it!"
        }

        const jsonPatch: JsonPatch = [replaceOp]

        const response = await test.sendRequest(
            RequestBuilder.patch("/test/methods/patch")
                .body(JSON.stringify(jsonPatch))
                .build()
        )

        expect(JSON.parse(response.body)).toEqual({
            name: "I patched it!",
            age: 42
        })
    })

    it("when_request_made_for_endpoint_that_does_not_return_response_then_app_returns_http_status_500", async () => {
        const response = await test.sendRequest(
            RequestBuilder.get("/test/no-return").build()
        )

        expect(response.statusCode).toEqual(500)
    })

    describe.each([
        ["/test/path-test"],
        ["/test/injected-path-test"]
    ])("when_request_made_with_path_param_then_app_passes_value_to_endpoint(%s)", (path) => {
        it("passes path param value", async () => {
            const response = await test.sendRequest(
                RequestBuilder.get(`${path}/steve/37`).build()
            )

            expect(response.body).toEqual("Hey steve, you are 37")
        })
    })

    describe.each([
        ["/test/query-test"],
        ["/test/injected-query-test"]
    ])("when_request_made_with_query_param_then_app_passes_value_to_endpoint(%s)", (path) => {
        it("passes query param value", async () => {
            const response = await test.sendRequest(
                RequestBuilder.get(path)
                    .query("magic", "enabled")
                    .build()
            )

            expect(response.body).toEqual("Magic status: enabled")
        })
    })

    it("when_raw_api_gateway_v2_event_contains_query_param_then_app_passes_value_to_endpoint", async () => {
        const response = await test.app.run(
            createApiGatewayV2Event("/test/query-test/", { magic: "enabled" }),
            {}
        )

        expect(response.statusCode).toEqual(200)
        expect(response.body).toEqual("Magic status: enabled")
    })

    describe.each([
        ["/test/header-test"],
        ["/test/injected-header-test"]
    ])("when_request_made_with_header_then_app_passes_value_to_endpoint(%s)", (path) => {
        it("passes header value", async () => {
            const response = await test.sendRequest(
                RequestBuilder.get(path)
                    .header("x-test-header", "header_value")
                    .build()
            )

            expect(response.body).toEqual("Header: header_value")
        })
    })

    it("when_controller_produces_decorator_present_then_response_content_type_header_is_correct", async () => {
        const response = await test.sendRequest(
            RequestBuilder.get("/test").build()
        )

        expect(response.headers["content-type"]).toEqual("text/plain")
    })

    it("when_controller_produces_decorator_present_then_response_body_is_correct", async () => {
        const response = await test.sendRequest(
            RequestBuilder.get("/test").build()
        )

        expect(response.body).toEqual("OK")
    })

    it("when_endpoint_produces_decorator_present_then_response_content_type_header_is_correct", async () => {
        const response = await test.sendRequest(
            RequestBuilder.get("/test/produces").build()
        )

        expect(response.headers["content-type"]).toEqual("application/json")
    })

    it("when_endpoint_produces_decorator_present_then_response_body_is_correct", async () => {
        const response = await test.sendRequest(
            RequestBuilder.get("/test/produces").build()
        )

        expect(JSON.parse(response.body)).toEqual({
            some: "value"
        })
    })

    describe.each([
        [[""]],
        [["   "]],
        [null],
        [undefined]
    ])("when_app_built_with_invalid_controller_path_then_error_is_thrown(%s)", (controllerPath) => {
        it("throws", () => {
            expect(() => new ApiLambdaApp(controllerPath as any)).toThrow()
        })
    })

    it("when_app_built_with_missing_controller_path_then_error_is_thrown", async () => {
        await expect(async () =>
            await (new ApiLambdaApp(["/some/fake/path"])).initialiseControllers()
        ).rejects.toThrow()
    })
})
