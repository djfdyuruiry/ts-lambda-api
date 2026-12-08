import path from "path"

import type { ALBEvent, APIGatewayProxyEvent, APIGatewayProxyEventV2 } from "aws-lambda"
import { Container } from "inversify"

import { ApiLambdaApp, RequestBuilder } from "../../dist/ts-lambda-api"

import { TestBase } from "./TestBase"

function createApiGatewayV2Event(rawPath: string): APIGatewayProxyEventV2 {
    return {
        version: "2.0",
        routeKey: "$default",
        rawPath,
        rawQueryString: "",
        headers: {},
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

function createApiGatewayV1Event(path: string): APIGatewayProxyEvent {
    return {
        body: null,
        headers: {},
        httpMethod: "GET",
        isBase64Encoded: false,
        multiValueHeaders: {},
        multiValueQueryStringParameters: null,
        path,
        pathParameters: null,
        queryStringParameters: null,
        requestContext: {
            accountId: "123456789012",
            apiId: "api-id",
            authorizer: {},
            httpMethod: "GET",
            identity: {
                accessKey: null,
                accountId: null,
                apiKey: null,
                apiKeyId: null,
                caller: null,
                clientCert: null,
                cognitoAuthenticationProvider: null,
                cognitoAuthenticationType: null,
                cognitoIdentityId: null,
                cognitoIdentityPoolId: null,
                principalOrgId: null,
                sourceIp: "127.0.0.1",
                user: null,
                userAgent: "jest",
                userArn: null
            },
            path,
            protocol: "HTTP/1.1",
            requestId: "request-id",
            requestTime: "16/Mar/2026:00:00:00 +0000",
            requestTimeEpoch: 0,
            resourceId: "resource-id",
            resourcePath: "/{proxy+}",
            stage: "prod"
        },
        resource: "/{proxy+}",
        stageVariables: null
    }
}

function createAlbEvent(path: string): ALBEvent {
    return {
        body: null,
        headers: {},
        httpMethod: "GET",
        isBase64Encoded: false,
        multiValueHeaders: {},
        multiValueQueryStringParameters: null,
        path,
        queryStringParameters: null,
        requestContext: {
            elb: {
                targetGroupArn: "arn:aws:elasticloadbalancing:ap-southeast-2:123456789012:targetgroup/test/123"
            }
        }
    }
}

describe("ApiLambdaAppTests", () => {
    let test: TestBase

    beforeEach(() => {
        test = new TestBase()
        test.setup()
    })

    it("when_custom_config_passed_to_app_then_it_is_respected", async () => {
        test.appConfig.base = "api/v1/"
        test.app = new ApiLambdaApp(TestBase.CONTROLLERS_PATH, test.appConfig)

        let response = await test.sendRequest(
            RequestBuilder.get("/test").build()
        )

        expect(response.statusCode).toEqual(404)

        response = await test.sendRequest(
            RequestBuilder.get("/api/v1/test").build()
        )

        expect(response.statusCode).toEqual(200)
    })

    it("when_custom_container_passed_to_app_then_it_is_available_for_configuration", () => {
        const container = new Container({ autobind: true })

        const app = new ApiLambdaApp(
            TestBase.CONTROLLERS_PATH,
            test.appConfig,
            true,
            container
        )

        app.configureApp(c => expect(c).toBe(container))
    })

    it("when_default_app_container_then_contoller_path_must_be_valid", () => {
        expect(() => new ApiLambdaApp(
            ["  "],
            test.appConfig
        )).toThrow()
    })

    it("when_default_app_container_then_contoller_path_is_required", () => {
        expect(() => new ApiLambdaApp(
            undefined,
            test.appConfig
        )).toThrow()
    })

    it("when_custom_container_passed_to_app_with_auto_bind_injectable_enabled_then_contoller_path_must_be_valid", () => {
        const container = new Container({ autobind: true })

        expect(() => new ApiLambdaApp(
            ["  "],
            test.appConfig,
            true,
            container
        )).toThrow()
    })

    it("when_custom_container_passed_to_app_with_auto_bind_injectable_enabled_then_contoller_path_is_required", () => {
        const container = new Container({ autobind: true })

        expect(() => new ApiLambdaApp(
            undefined,
            test.appConfig,
            true,
            container
        )).toThrow()
    })

    it("when_custom_container_passed_to_app_with_auto_bind_injectable_disabled_then_contoller_path_can_be_undefined", () => {
        const container = new Container()

        const app = new ApiLambdaApp(
            undefined,
            test.appConfig,
            false,
            container
        )

        app.configureApp(c => expect(c).toBe(container))
    })

    it("when_custom_container_passed_to_app_with_auto_bind_injectable_disabled_then_contoller_path_ignored", () => {
        const container = new Container()

        const app = new ApiLambdaApp(
            [" "],
            test.appConfig,
            false,
            container
        )

        app.configureApp(c => expect(c).toBe(container))
    })

    it("when_api_is_configured_using_app_then_configuration_is_respected", async () => {
        test.app.configureApi(a => a.get("/manual-endpoint", (_, res) => {
            res.send("OK")
        }))

        const response = await test.sendRequest(
            RequestBuilder.get("/manual-endpoint").build()
        )

        expect(response.statusCode).toEqual(200)
    })

    it("when_raw_api_gateway_v2_event_passed_to_run_then_event_is_processed", async () => {
        const response = await test.app.run(createApiGatewayV2Event("/test"), {})

        expect(response.statusCode).toEqual(200)
        expect(response.body).toEqual("OK")
    })

    it("when_raw_api_gateway_v1_event_passed_to_run_then_event_is_processed", async () => {
        const response = await test.app.run(createApiGatewayV1Event("/test"), {})

        expect(response.statusCode).toEqual(200)
        expect(response.body).toEqual("OK")
    })

    it("when_raw_alb_event_passed_to_run_then_event_is_processed", async () => {
        const response = await test.app.run(createAlbEvent("/test"), {})

        expect(response.statusCode).toEqual(200)
        expect(response.body).toEqual("OK")
    })

    it("when_handler_created_then_raw_event_is_processed", async () => {
        const handler = test.app.createHandler()

        const response = await handler(createApiGatewayV2Event("/test"), {} as any, (() => {}) as any)

        expect(response.statusCode).toEqual(200)
        expect(response.body).toEqual("OK")
    })

    it("when_only_top_level_controllers_path_passed_then_nested_controllers_are_loaded", async () => {
        const app = new ApiLambdaApp(
            [path.join(__dirname, "..", "js", "test-controllers")],
            test.appConfig
        )

        const response = await app.run(createApiGatewayV2Event("/nested"), {})

        expect(response.statusCode).toEqual(200)
        expect(response.body).toEqual("nested-ok")
    })

    it("when_overlapping_controller_roots_passed_then_nested_controllers_still_resolve", async () => {
        const rootPath = path.join(__dirname, "..", "js", "test-controllers")
        const nestedPath = path.join(rootPath, "nested")
        const app = new ApiLambdaApp([rootPath, nestedPath], test.appConfig)

        const response = await app.run(createApiGatewayV2Event("/nested"), {})

        expect(response.statusCode).toEqual(200)
        expect(response.body).toEqual("nested-ok")
    })
})
