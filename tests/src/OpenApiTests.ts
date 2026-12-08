import { load } from "js-yaml"
import { OpenAPIObject, SecuritySchemeObject, PathItemObject, ParameterObject, ResponseObject, RequestBodyObject, OperationObject, MediaTypeObject, SchemaObject } from "openapi3-ts/oas31"

import { RequestBuilder, ApiLambdaApp } from "../../dist/ts-lambda-api"

import { TestBase } from "./TestBase"
import { TestAuthFilter } from "./test-components/TestAuthFilter";
import { ResponseWithValue } from './test-components/model/ResponseWithValue';
import { TestCustomAuthFilter } from "./test-components/TestCustomAuthFilter";

const ROUTE_COUNT = 55
const HTTP_METHODS = ["get", "put", "post", "delete", "options", "head", "patch", "trace"]

async function requestOpenApiSpec(test: TestBase, specFileFormat: string = "json", derserialize: boolean = false): Promise<ResponseWithValue<OpenAPIObject>> {
    const response: ResponseWithValue<OpenAPIObject> = await test.sendRequest(
        RequestBuilder.get(`${test["appConfig"].base || ""}/open-api.${specFileFormat}`).build()
    )

    if (derserialize) {
        if (specFileFormat === "json") {
            response.value = JSON.parse(response.body)
        } else {
            response.value = load(response.body) as any
        }
    }

    return response
}

async function requestParsedOpenApiSpec(test: TestBase, specFileFormat: string = "json"): Promise<ResponseWithValue<OpenAPIObject>> {
    return await requestOpenApiSpec(test, specFileFormat, true)
}

async function getOpenApiEndpoint(test: TestBase, specFormat: string, path: string, method: string): Promise<OperationObject> {
    const response = await requestParsedOpenApiSpec(test, specFormat)
    const pathEndpoint: PathItemObject = response.value.paths[path]
    return pathEndpoint[method] as OperationObject
}

describe("OpenApiTests", () => {
    let test: TestBase

    beforeEach(() => {
        test = new TestBase()
        test.setup({
            name: "Test API",
            version: "v1",
            openApi: {
                enabled: true
            }
        })
    })

    describe.each([
        ["json"],
        ["yml"]
    ])("when_openapi_enabled_then_request_to_openapi_spec_returns_200_ok(%s)", (specFormat) => {
        it("returns 200", async () => {
            const response = await requestOpenApiSpec(test, specFormat)
            expect(response.statusCode).toEqual(200)
        })
    })

    describe.each([
        ["json"],
        ["yml"]
    ])("when_openapi_enabled_then_openapi_spec_contains_api_info(%s)", (specFormat) => {
        it("contains api info", async () => {
            const response = await requestParsedOpenApiSpec(test, specFormat)
            expect(response.value.info.title).toEqual("Test API")
            expect(response.value.info.version).toEqual("v1")
        })
    })

    describe.each([
        ["json"],
        ["yml"]
    ])("when_openapi_enabled_and_base_url_defined_then_openapi_spec_contains_server_with_base_url(%s)", (specFormat) => {
        it("contains server with base url", async () => {
            test.setup({
                name: "Test API",
                version: "v1",
                base: "/api/v1",
                openApi: {
                    enabled: true
                }
            })

            await test["app"].initialiseControllers()

            const response = await requestParsedOpenApiSpec(test, specFormat)

            expect(response.value.servers).not.toHaveLength(0)
            expect(response.value.servers[0].url).toEqual("/api/v1")
        })
    })

    describe.each([
        ["json"],
        ["yml"]
    ])("when_openapi_enabled_then_openapi_spec_contains_all_declared_endpoints(%s)", (specFormat) => {
        it("contains all declared endpoints", async () => {
            const response = await requestParsedOpenApiSpec(test, specFormat)
            const paths = response.value.paths
            let actualPathCount = 0

            for (const path in paths) {
                if (!paths.hasOwnProperty(path)) {
                    continue
                }

                for (const method in paths[path]) {
                    if (!paths[path].hasOwnProperty(method)) {
                        continue
                    }

                    if (HTTP_METHODS.includes(method)) {
                        actualPathCount++
                    }
                }
            }

            expect(actualPathCount).toBe(ROUTE_COUNT)
        })
    })

    describe.each([
        ["json"],
        ["yml"]
    ])("when_openapi_enabled_then_openapi_spec_contains_operation_name(%s)", (specFormat) => {
        it("contains operation name", async () => {
            const endpoint = await getOpenApiEndpoint(test, specFormat, "/test/open-api", "get")
            expect(endpoint.summary).toBe("get stuff")
        })
    })

    describe.each([
        ["json"],
        ["yml"]
    ])("when_openapi_enabled_then_openapi_spec_contains_operation_description(%s)", (specFormat) => {
        it("contains operation description", async () => {
            const endpoint = await getOpenApiEndpoint(test, specFormat, "/test/open-api", "get")
            expect(endpoint.description).toBe("go get some stuff")
        })
    })

    describe.each([
        ["json"],
        ["yml"]
    ])("when_openapi_enabled_then_openapi_spec_contains_api_name(%s)", (specFormat) => {
        it("contains api name", async () => {
            const response = await requestParsedOpenApiSpec(test, specFormat)
            const tag = response.value.tags.find(t => t.name === "Open API Test")
            expect(tag).toBeDefined()
        })
    })

    describe.each([
        ["json"],
        ["yml"]
    ])("when_openapi_enabled_then_openapi_spec_contains_api_description(%s)", (specFormat) => {
        it("contains api description", async () => {
            const response = await requestParsedOpenApiSpec(test, specFormat)
            const tag = response.value.tags.find(t => t.name === "Open API Test")
            expect(tag.description).toBe("Endpoints with OpenAPI decorators")
        })
    })

    describe.each([
        ["json"],
        ["yml"]
    ])("when_open_api_enabled_and_controller_is_marked_ignored_then_openapi_spec_does_not_contain_api(%s)", (specFormat) => {
        it("does not contain ignored spec", async () => {
            const response = await requestParsedOpenApiSpec(test, specFormat)
            const paths = Object.keys(response.value.paths);

            expect(paths).not.toContain('/test/internal/header')
        })
    })

    describe.each([
        ["json"],
        ["yml"]
    ])("when_open_api_enabled_and_endpoint_is_marked_ignored_then_openapi_spec_does_not_contain_endpoint(%s)", (specFormat) => {
        it("does not contain ignored endpoint", async () => {
            const response = await requestParsedOpenApiSpec(test, specFormat)
            const paths = Object.keys(response.value.paths);

            expect(paths).toContain('/test/part-internal/public')
            expect(paths).not.toContain('/test/part-internal/private')
        })
    })

    describe.each([
        ["json"],
        ["yml"]
    ])("when_openapi_enabled_then_openapi_spec_contains_parameters(%s)", (specFormat) => {
        it("contains parameters", async () => {
            const pathEndpoint = await getOpenApiEndpoint(test, specFormat, "/test/path-test/{name}/{age}", "get")
            expect(pathEndpoint.parameters).toBeDefined()
        })
    })

    describe.each([
        ["json"],
        ["yml"]
    ])("when_openapi_enabled_then_openapi_spec_contains_multiple_parameters(%s)", (specFormat) => {
        it("contains multiple parameters", async () => {
            const pathEndpoint = await getOpenApiEndpoint(test, specFormat, "/test/path-test/{name}/{age}", "get")
            expect(pathEndpoint.parameters.length).toBe(2)
        })
    })

    describe.each([
        ["json"],
        ["yml"]
    ])("when_openapi_enabled_then_openapi_spec_contains_header_parameters(%s)", (specFormat) => {
        it("contains header parameters", async () => {
            const headerEndpoint = await getOpenApiEndpoint(test, specFormat, "/test/header-test", "get")
            const headerParameter = headerEndpoint.parameters[0] as ParameterObject

            expect(headerParameter.in).toEqual("header")
            expect(headerParameter.name).toEqual("x-test-header")
            expect(headerParameter.schema).toEqual({})
        })
    })

    describe.each([
        ["json"],
        ["yml"]
    ])("when_openapi_enabled_then_openapi_spec_contains_header_parameters_with_info(%s)", (specFormat) => {
        it("contains header parameters with info", async () => {
            const pathEndpoint: PathItemObject = await getOpenApiEndpoint(test, specFormat, "/test/open-api/header-info-test", "get")
            let headerParameter = pathEndpoint.parameters[0] as ParameterObject
            const schema: SchemaObject = headerParameter.schema as SchemaObject

            expect(headerParameter.in).toEqual("header")
            expect(headerParameter.name).toEqual("x-test-header")
            expect(headerParameter.description).toEqual("test header param")
            expect(schema).toEqual({
                example: '"a string"',
                type: "string"
            })

            headerParameter = pathEndpoint.parameters[1] as ParameterObject
            const schema2 = headerParameter.content["application/json"].schema as SchemaObject

            expect(headerParameter.in).toEqual("header")
            expect(headerParameter.name).toEqual("x-test-header2")
            expect(headerParameter.description).toEqual("test header param 2")
            expect(schema2.type).toEqual("object")
            expect(schema2.properties).toEqual({
                "name": {
                    "type": "string",
                    "example": "name"
                },
                "age": {
                    "type": "number",
                    "example": 18
                },
                "location": {
                    "type": "object",
                    "example": "{\n  \"city\": \"city\",\n  \"country\": \"country\",\n  \"localeCodes\": [\n    10,\n    20,\n    30\n  ]\n}",
                    "properties": {
                        "city": {
                            "type": "string",
                            "example": "city"
                        },
                        "country": {
                            "type": "string",
                            "example": "country"
                        },
                        "localeCodes": {
                            "type": "array",
                            "example": "[\n  10,\n  20,\n  30\n]",
                            "items": {
                                "type": "number",
                                "example": 10
                            }
                        }
                    }
                },
                "roles": {
                    "type": "array",
                    "example": "[\n  \"role1\",\n  \"role2\",\n  \"roleN\"\n]",
                    "items": {
                        "type": "string",
                        "example": "role1"
                    }
                }
            })
        })
    })

    describe.each([
        ["json"],
        ["yml"]
    ])("when_openapi_enabled_then_openapi_spec_contains_path_parameters(%s)", (specFormat) => {
        it("contains path parameters", async () => {
            const pathEndpoint: PathItemObject = await getOpenApiEndpoint(test, specFormat, "/test/path-test/{name}/{age}", "get")
            const nameParameter = pathEndpoint.parameters[0] as ParameterObject
            const ageParameter = pathEndpoint.parameters[1] as ParameterObject

            expect(nameParameter.in).toEqual("path")
            expect(nameParameter.name).toEqual("name")
            expect(nameParameter.required).toBe(true)
            expect(nameParameter.schema).toEqual({})

            expect(ageParameter.in).toEqual("path")
            expect(ageParameter.name).toEqual("age")
            expect(ageParameter.required).toBe(true)
            expect(ageParameter.schema).toEqual({})
        })
    })

    describe.each([
        ["json"],
        ["yml"]
    ])("when_openapi_enabled_then_openapi_spec_contains_path_parameters_with_info(%s)", (specFormat) => {
        it("contains path parameters with info", async () => {
            const pathEndpoint: PathItemObject = await getOpenApiEndpoint(test, specFormat, "/test/open-api/path-info-test/{pathTest}", "get")
            const pathParameter = pathEndpoint.parameters[0] as ParameterObject
            const contentSchema = pathParameter.schema

            expect(pathParameter.in).toEqual("path")
            expect(pathParameter.name).toEqual("pathTest")
            expect(pathParameter.description).toEqual("test path param")
            expect(pathParameter.required).toEqual(true)
            expect(contentSchema).toEqual({
                example: '"a string"',
                type: "string"
            })
        })
    })

    describe.each([
        ["json"],
        ["yml"]
    ])("when_openapi_enabled_then_openapi_spec_contains_query_parameters(%s)", (specFormat) => {
        it("contains query parameters", async () => {
            const pathEndpoint: PathItemObject = await getOpenApiEndpoint(test, specFormat, "/test/query-test", "get")
            const queryParameter = pathEndpoint.parameters[0] as ParameterObject

            expect(queryParameter.in).toEqual("query")
            expect(queryParameter.name).toEqual("magic")
            expect(queryParameter.schema).toEqual({})
        })
    })

    describe.each([
        ["json"],
        ["yml"]
    ])("when_openapi_enabled_then_openapi_spec_contains_query_parameters_with_info(%s)", (specFormat) => {
        it("contains query parameters with info", async () => {
            const pathEndpoint: PathItemObject = await getOpenApiEndpoint(test, specFormat, "/test/open-api/query-info-test", "get")
            let queryParameter = pathEndpoint.parameters[0] as ParameterObject
            const schema: SchemaObject = queryParameter.schema as SchemaObject

            expect(queryParameter.in).toEqual("query")
            expect(queryParameter.name).toEqual("queryTest")
            expect(queryParameter.description).toEqual("test query param")
            expect(schema).toEqual({
                example: "1",
                type: "number"
            })

            queryParameter = pathEndpoint.parameters[1] as ParameterObject
            const schema2 = queryParameter.schema as SchemaObject

            expect(queryParameter.in).toEqual("query")
            expect(queryParameter.name).toEqual("queryTest2")
            expect(queryParameter.description).toEqual("test query param 2")
            expect(queryParameter.required).toEqual(true)
            expect(queryParameter.style).toEqual("pipeDelimited")
            expect(queryParameter.explode).toEqual(false)
            expect(queryParameter.example).toEqual("1|2|3")
            expect(schema2).toEqual({
                type: "array",
                items: {
                    type: "number"
                }
            })
        })
    })

    describe.each([
        ["json", {path: "/test/consumes", contentType: "text/plain"}],
        ["json", {path: "/test/consumes/xml", contentType: "application/xml"}],
        ["json", {path: "/test/open-api", contentType: "application/json"}],
        ["yml", {path: "/test/consumes", contentType: "text/plain"}],
        ["yml", {path: "/test/consumes/xml", contentType: "application/xml"}],
        ["yml", {path: "/test/open-api", contentType: "application/json"}]
    ])("when_openapi_enabled_then_openapi_spec_contains_request_content_type(%s, %j)", (specFormat, params) => {
        it("contains request content type", async () => {
            const endpoint = await getOpenApiEndpoint(test, specFormat, params.path, "post")
            const requestBody = endpoint.requestBody as RequestBodyObject

            expect(requestBody.content).toBeDefined()
            expect(requestBody.content[params.contentType]).toBeDefined()
            expect(requestBody.description).toEqual("")
        })
    })

    describe.each([
        ["json"],
        ["yml"]
    ])("when_openapi_enabled_then_openapi_spec_contains_request_content(%s)", (specFormat) => {
        it("contains request content", async () => {
            const endpoint = await getOpenApiEndpoint(test, specFormat, "/test/open-api", "post")
            const request = endpoint.requestBody as RequestBodyObject

            expect(request.content["application/json"]).toBeDefined()
        })
    })

    describe.each([
        ["json"],
        ["yml"]
    ])("when_openapi_enabled_then_openapi_spec_contains_request_example(%s)", (specFormat) => {
        it("contains request example", async () => {
            const endpoint = await getOpenApiEndpoint(test, specFormat, "/test/open-api", "post")
            const request = endpoint.requestBody as RequestBodyObject
            const requestContent: MediaTypeObject = request.content["application/json"]

            expect(requestContent.example).toBe(`{
  "name": "name",
  "age": 18,
  "location": {
    "city": "city",
    "country": "country",
    "localeCodes": [
      10,
      20,
      30
    ]
  },
  "roles": [
    "role1",
    "role2",
    "roleN"
  ]
}`)
        })
    })

    describe.each([
        ["json"],
        ["yml"]
    ])("when_openapi_enabled_then_openapi_spec_contains_request_schema(%s)", (specFormat) => {
        it("contains request schema", async () => {
            const endpoint = await getOpenApiEndpoint(test, specFormat, "/test/open-api", "post")
            const request = endpoint.requestBody as RequestBodyObject
            const requestContent: MediaTypeObject = request.content["application/json"]
            const schema: SchemaObject = requestContent.schema as SchemaObject

            expect(schema.type).toEqual("object")
            expect(schema.properties).toEqual({
                "name": {
                    "type": "string",
                    "example": "name"
                },
                "age": {
                    "type": "number",
                    "example": 18
                },
                "location": {
                    "type": "object",
                    "example": "{\n  \"city\": \"city\",\n  \"country\": \"country\",\n  \"localeCodes\": [\n    10,\n    20,\n    30\n  ]\n}",
                    "properties": {
                        "city": {
                            "type": "string",
                            "example": "city"
                        },
                        "country": {
                            "type": "string",
                            "example": "country"
                        },
                        "localeCodes": {
                            "type": "array",
                            "example": "[\n  10,\n  20,\n  30\n]",
                            "items": {
                                "type": "number",
                                "example": 10
                            }
                        }
                    }
                },
                "roles": {
                    "type": "array",
                    "example": "[\n  \"role1\",\n  \"role2\",\n  \"roleN\"\n]",
                    "items": {
                        "type": "string",
                        "example": "role1"
                    }
                }
            })
        })
    })

    describe.each([
        ["json"],
        ["yml"]
    ])("when_openapi_enabled_then_openapi_spec_contains_request_example_for_primitive_types(%s)", (specFormat) => {
        it("contains request example for primitive types", async () => {
            const endpoint = await getOpenApiEndpoint(test, specFormat, "/test/open-api/plain", "post")
            const request = endpoint.requestBody as RequestBodyObject
            const requestContent: MediaTypeObject = request.content["text/plain"]

            expect(requestContent.example).toBe(`"a string"`)
        })
    })

    describe.each([
        ["json"],
        ["yml"]
    ])("when_openapi_enabled_then_openapi_spec_contains_request_schema_for_primitive_types(%s)", (specFormat) => {
        it("contains request schema for primitive types", async () => {
            const endpoint = await getOpenApiEndpoint(test, specFormat, "/test/open-api/plain", "post")
            const request = endpoint.requestBody as RequestBodyObject
            const requestContent: MediaTypeObject = request.content["text/plain"]
            const schema: SchemaObject = requestContent.schema as SchemaObject

            expect(schema.type).toEqual("string")
            expect(schema.example).toEqual(`"a string"`)
        })
    })

    describe.each([
        ["json"],
        ["yml"]
    ])("when_openapi_enabled_then_openapi_spec_contains_custom_request_examples(%s)", (specFormat) => {
        it("contains custom request examples", async () => {
            const endpoint = await getOpenApiEndpoint(test, specFormat, "/test/open-api/custom-info", "post")
            const request = endpoint.requestBody as RequestBodyObject
            const content: MediaTypeObject = request.content["application/json"]

            expect(content.example).toEqual(`{"name": "some name", "age": 22}`)
        })
    })

    describe.each([
        ["json"],
        ["yml"]
    ])("when_openapi_enabled_then_openapi_spec_contains_custom_request_descriptions(%s)", (specFormat) => {
        it("contains custom request descriptions", async () => {
            const endpoint = await getOpenApiEndpoint(test, specFormat, "/test/open-api/custom-info", "post")
            const request = endpoint.requestBody as RequestBodyObject

            expect(request.description).toEqual(`Details for a person`)
        })
    })

    describe.each([
        ["json"],
        ["yml"]
    ])("when_openapi_enabled_then_openapi_spec_contains_request_schema_for_files(%s)", (specFormat) => {
        it("contains request schema for files", async () => {
            const endpoint = await getOpenApiEndpoint(test, specFormat, "/test/open-api/files", "post")
            const request = endpoint.requestBody as RequestBodyObject
            const content = request.content["application/octet-stream"]
            const schema = content.schema as SchemaObject

            expect(schema.type).toEqual("string")
            expect(schema.format).toEqual("binary")
        })
    })

    describe.each([
        ["json", {path: "/test", contentType: "text/plain"}],
        ["json", {path: "/test/ei-decorator", contentType: "application/json"}],
        ["json", {path: "/test/open-api", contentType: "application/json"}],
        ["json", {path: "/test/produces", contentType: "application/json"}],
        ["yml", {path: "/test", contentType: "text/plain"}],
        ["yml", {path: "/test/ei-decorator", contentType: "application/json"}],
        ["yml", {path: "/test/open-api", contentType: "application/json"}],
        ["yml", {path: "/test/produces", contentType: "application/json"}]
    ])("when_openapi_enabled_then_openapi_spec_contains_response_content_type(%s, %j)", (specFormat, params) => {
        it("contains response content type", async () => {
            const endpoint = await getOpenApiEndpoint(test, specFormat, params.path, "get")
            const defaultResponse = endpoint.responses.default as ResponseObject

            expect(defaultResponse.content).toBeDefined()
            expect(defaultResponse.content[params.contentType]).toBeDefined()
            expect(defaultResponse.description).toEqual("")
        })
    })

    describe.each([
        ["json"],
        ["yml"]
    ])("when_openapi_enabled_then_openapi_spec_contains_response_per_status_code(%s)", (specFormat) => {
        it("contains response per status code", async () => {
            const endpoint = await getOpenApiEndpoint(test, specFormat, "/test/open-api", "post")

            expect(endpoint.responses["201"]).toBeDefined()
            expect(endpoint.responses["400"]).toBeDefined()
            expect(endpoint.responses["500"]).toBeDefined()
        })
    })

    describe.each([
        ["json"],
        ["yml"]
    ])("when_openapi_enabled_then_openapi_spec_contains_response_content_per_status_code(%s)", (specFormat) => {
        it("contains response content per status code", async () => {
            const endpoint = await getOpenApiEndpoint(test, specFormat, "/test/open-api", "post")

            expect(endpoint.responses["201"].content["application/json"]).toBeDefined()
            expect(endpoint.responses["400"].content["application/json"]).toBeDefined()
            expect(endpoint.responses["500"].content["application/json"]).toBeDefined()
        })
    })

    describe.each([
        ["json"],
        ["yml"]
    ])("when_openapi_enabled_then_openapi_spec_contains_response_example(%s)", (specFormat) => {
        it("contains response example", async () => {
            const endpoint = await getOpenApiEndpoint(test, specFormat, "/test/open-api", "post")
            const response_201: ResponseObject = endpoint.responses["201"]
            const content_201: MediaTypeObject = response_201.content["application/json"]

            expect(content_201.example).toBe(`{
  "name": "name",
  "age": 18,
  "location": {
    "city": "city",
    "country": "country",
    "localeCodes": [
      10,
      20,
      30
    ]
  },
  "roles": [
    "role1",
    "role2",
    "roleN"
  ]
}`)

            const response_400: ResponseObject = endpoint.responses["400"]
            const content_400: MediaTypeObject = response_400.content["application/json"]

            expect(content_400.example).toBe(`{
  "statusCode": 500,
  "error": "error description"
}`)
        })
    })

    describe.each([
        ["json"],
        ["yml"]
    ])("when_openapi_enabled_then_openapi_spec_contains_response_schema(%s)", (specFormat) => {
        it("contains response schema", async () => {
            const endpoint = await getOpenApiEndpoint(test, specFormat, "/test/open-api", "post")
            const response_201: ResponseObject = endpoint.responses["201"]
            const content_201: MediaTypeObject = response_201.content["application/json"]
            const schema_201: SchemaObject = content_201.schema as SchemaObject

            expect(schema_201.type).toEqual("object")
            expect(schema_201.properties).toEqual({
                "name": {
                    "type": "string",
                    "example": "name"
                },
                "age": {
                    "type": "number",
                    "example": 18
                },
                "location": {
                    "type": "object",
                    "example": "{\n  \"city\": \"city\",\n  \"country\": \"country\",\n  \"localeCodes\": [\n    10,\n    20,\n    30\n  ]\n}",
                    "properties": {
                        "city": {
                            "type": "string",
                            "example": "city"
                        },
                        "country": {
                            "type": "string",
                            "example": "country"
                        },
                        "localeCodes": {
                            "type": "array",
                            "example": "[\n  10,\n  20,\n  30\n]",
                            "items": {
                                "type": "number",
                                "example": 10
                            }
                        }
                    }
                },
                "roles": {
                    "type": "array",
                    "example": "[\n  \"role1\",\n  \"role2\",\n  \"roleN\"\n]",
                    "items": {
                        "type": "string",
                        "example": "role1"
                    }
                }
            })

            const response_400: ResponseObject = endpoint.responses["400"]
            const content_400: MediaTypeObject = response_400.content["application/json"]
            const schema_400: SchemaObject = content_400.schema as SchemaObject

            expect(schema_400.type).toEqual("object")
            expect(schema_400.properties).toEqual({
                statusCode: {
                    type: "number",
                    example: 500
                },
                error: {
                    type: "string",
                    example: "error description"
                }
            })
        })
    })

    describe.each([
        ["json"],
        ["yml"]
    ])("when_openapi_enabled_then_openapi_spec_contains_response_example_for_primitive_types(%s)", (specFormat) => {
        it("contains response example for primitive types", async () => {
            const endpoint = await getOpenApiEndpoint(test, specFormat, "/test/open-api", "get")
            const response: ResponseObject = endpoint.responses["200"]
            const content: MediaTypeObject = response.content["application/json"]

            expect(content.example).toBe(`"a string"`)
        })
    })

    describe.each([
        ["json"],
        ["yml"]
    ])("when_openapi_enabled_then_openapi_spec_contains_response_schema_for_primitive_types(%s)", (specFormat) => {
        it("contains response schema for primitive types", async () => {
            const endpoint = await getOpenApiEndpoint(test, specFormat, "/test/open-api", "get")
            const response: ResponseObject = endpoint.responses["200"]
            const content: MediaTypeObject = response.content["application/json"]
            const schema: SchemaObject = content.schema as SchemaObject

            expect(schema.type).toEqual("string")
            expect(schema.example).toEqual(`"a string"`)
        })
    })

    describe.each([
        ["json"],
        ["yml"]
    ])("when_openapi_enabled_then_openapi_spec_contains_response_schema_for_primitive_class_examples(%s)", (specFormat) => {
        it("contains response schema for primitive class examples", async () => {
            const endpoint = await getOpenApiEndpoint(test, specFormat, "/test/open-api/primitive-class-example", "get")
            const response: ResponseObject = endpoint.responses["200"]
            const content: MediaTypeObject = response.content["application/json"]
            const schema: SchemaObject = content.schema as SchemaObject

            expect(content.example).toEqual(30)

            expect(schema.type).toEqual("number")
            expect(schema.example).toEqual(30)
        })
    })

    describe.each([
        ["json"],
        ["yml"]
    ])("when_openapi_enabled_then_openapi_spec_contains_response_schema_for_primitive_class_array_examples(%s)", (specFormat) => {
        it("contains response schema for primitive class array examples", async () => {
            const endpoint = await getOpenApiEndpoint(test, specFormat, "/test/open-api/primitive-array-class-example", "get")
            const response: ResponseObject = endpoint.responses["200"]
            const content: MediaTypeObject = response.content["application/json"]
            const schema: SchemaObject = content.schema as SchemaObject

            expect(content.example).toEqual(`[
  "a",
  "b"
]`)

            expect(schema.type).toEqual("array")
            expect(schema.example).toEqual(`[
  "a",
  "b"
]`)

            const itemSchema = schema.items as SchemaObject

            expect(itemSchema.type).toEqual("string")
            expect(itemSchema.example).toEqual("a")
        })
    })

    describe.each([
        ["json"],
        ["yml"]
    ])("when_openapi_enabled_then_openapi_spec_contains_custom_response_examples(%s)", (specFormat) => {
        it("contains custom response examples", async () => {
            const endpoint = await getOpenApiEndpoint(test, specFormat, "/test/open-api/custom-info", "post")
            const response_201: ResponseObject = endpoint.responses["201"]
            const content_201: MediaTypeObject = response_201.content["application/json"]

            expect(content_201.example).toEqual(`{"name": "another name", "age": 30}`)

            const response_400: ResponseObject = endpoint.responses["400"]
            const content_400: MediaTypeObject = response_400.content["application/json"]

            expect(content_400.example).toEqual(`{"statusCode": 400, "error": "you screwed up"}`)
        })
    })

    describe.each([
        ["json"],
        ["yml"]
    ])("when_openapi_enabled_then_openapi_spec_contains_custom_response_descriptions(%s)", (specFormat) => {
        it("contains custom response descriptions", async () => {
            const endpoint = await getOpenApiEndpoint(test, specFormat, "/test/open-api/custom-info", "post")
            const response_201: ResponseObject = endpoint.responses["201"]

            expect(response_201.description).toEqual("Uploaded person information")

            const response_400: ResponseObject = endpoint.responses["400"]

            expect(response_400.description).toEqual("A bad request error message")
        })
    })

    describe.each([
        ["json"],
        ["yml"]
    ])("when_openapi_enabled_then_openapi_spec_contains_schemas_for_files(%s)", (specFormat) => {
        it("contains schemas for files", async () => {
            const endpoint = await getOpenApiEndpoint(test, specFormat, "/test/open-api/files", "post")
            const response = endpoint.responses["201"] as ResponseObject
            const content = response.content["application/octet-stream"]
            const schema = content.schema as SchemaObject

            expect(schema.type).toEqual("string")
            expect(schema.format).toEqual("binary")
        })
    })

    describe.each([
        ["json"],
        ["yml"]
    ])("when_openapi_enabled_then_openapi_spec_contains_schemas_for_constructor_only_types(%s)", (specFormat) => {
        it("contains schemas for constructor only types", async () => {
            const endpoint = await getOpenApiEndpoint(test, specFormat, "/test/open-api/constructor", "get")
            const response = endpoint.responses["200"] as ResponseObject
            const content = response.content["application/json"]
            const schema = content.schema as SchemaObject

            expect(schema.type).toEqual("object")
            expect(schema.properties).toEqual({
                "field": {
                    "type": "string",
                    "example": ""
                }
            })
        })
    })

    describe.each([
        ["json"],
        ["yml"]
    ])("when_openapi_enabled_then_openapi_spec_ignores_null_fields(%s)", (specFormat) => {
        it("ignores null fields", async () => {
            const endpoint = await getOpenApiEndpoint(test, specFormat, "/test/open-api/null-fields", "get")
            const response = endpoint.responses["200"] as ResponseObject
            const content = response.content["application/json"]
            const schema = content.schema as SchemaObject

            expect(schema.type).toEqual("object")
            expect(schema.properties).toEqual({
              "populatedField": {
                "type": "number",
                "example": 30
              },
              "emptyString": {
                "type": "string",
                "example": ""
              }
            })
        })
    })

    describe.each([
        ["json"],
        ["yml"]
    ])("when_openapi_enabled_then_openapi_spec_contains_schemas_without_unsupported_array_types(%s)", (specFormat) => {
        it("contains schemas without unsupported array types", async () => {
            const endpoint = await getOpenApiEndpoint(test, specFormat, "/test/open-api/edge-case", "get")
            const response = endpoint.responses["200"] as ResponseObject
            const content = response.content["application/json"]
            const schema = content.schema as SchemaObject

            expect(schema.type).toEqual("object")
            expect(Object.keys(schema.properties)).not.toContain("invalidArray")
        })
    })

    describe.each([
        ["json"],
        ["yml"]
    ])("when_openapi_enabled_then_openapi_spec_contains_schemas_with_object_array_types(%s)", (specFormat) => {
        it("contains schemas with object array types", async () => {
            const endpoint = await getOpenApiEndpoint(test, specFormat, "/test/open-api/edge-case", "get")
            const response = endpoint.responses["200"] as ResponseObject
            const content = response.content["application/json"]
            const schema = content.schema as SchemaObject

            expect(schema.type).toEqual("object")
            expect(Object.keys(schema.properties)).toContain("arrayOfObjects")

            const arrayOfObjectsSchema = schema.properties["arrayOfObjects"] as SchemaObject

            expect(arrayOfObjectsSchema.type).toEqual("array")

            const arrayOfObjectsItemsSchema = arrayOfObjectsSchema.items as SchemaObject

            expect(arrayOfObjectsItemsSchema.type).toEqual("object")
            expect(arrayOfObjectsItemsSchema.properties).toEqual({
                "field1": {
                    "type": "string",
                    "example": "field1"
                },
                "field2": {
                    "type": "number",
                    "example": 2
                },
                "field3": {
                    "type": "array",
                    "example": "[\n  1,\n  2,\n  3\n]",
                    "items": {
                        "type": "number",
                        "example": 1
                    }
                }
            })
        })
    })

    describe.each([
        ["json"],
        ["yml"]
    ])("when_openapi_enabled_then_openapi_spec_contains_schemas_with_array_array_types(%s)", (specFormat) => {
        it("contains schemas with array array types", async () => {
            const endpoint = await getOpenApiEndpoint(test, specFormat, "/test/open-api/edge-case", "get")
            const response = endpoint.responses["200"] as ResponseObject
            const content = response.content["application/json"]
            const schema = content.schema as SchemaObject

            expect(schema.type).toEqual("object")
            expect(Object.keys(schema.properties)).toContain("arrayOfArrays")

            const arrayOfObjectsSchema = schema.properties["arrayOfArrays"] as SchemaObject

            expect(arrayOfObjectsSchema.type).toEqual("array")
            expect(arrayOfObjectsSchema.items).toEqual({
                "type": "array",
                "example": "[\n  \"a\",\n  \"b\",\n  \"c\"\n]",
                "items": {
                    "type": "string",
                    "example": "a"
                }
            })
        })
    })

    describe.each([
        ["json"],
        ["yml"]
    ])("when_openapi_enabled_then_openapi_spec_contains_schemas_with_example_object_array_types_at_root(%s)", (specFormat) => {
        it("contains schemas with example object array types at root", async () => {
            const endpoint = await getOpenApiEndpoint(test, specFormat, "/test/open-api/example-array-objects", "get")
            const response = endpoint.responses["200"] as ResponseObject
            const content = response.content["application/json"]
            const schema: SchemaObject = content.schema as SchemaObject

            expect(schema.type).toEqual("array")
            expect(schema.example).toEqual(`[
  {},
  {},
  {}
]`)

            const arrayItemsSchema = schema.items as SchemaObject

            expect(arrayItemsSchema.type).toEqual("object")
            expect(arrayItemsSchema.additionalProperties).toEqual(true)
        })
    })

    describe.each([
        ["json"],
        ["yml"]
    ])("when_openapi_enabled_then_openapi_spec_contains_schemas_with_object_array_types_at_root(%s)", (specFormat) => {
        it("contains schemas with object array types at root", async () => {
            const endpoint = await getOpenApiEndpoint(test, specFormat, "/test/open-api/array-objects", "get")
            const response = endpoint.responses["200"] as ResponseObject
            const content = response.content["application/json"]
            const schema: SchemaObject = content.schema as SchemaObject

            expect(schema.type).toEqual("array")

            expect(schema.example).toEqual(`[
  {
    "name": "name",
    "age": 18,
    "location": {
      "city": "city",
      "country": "country",
      "localeCodes": [
        10,
        20,
        30
      ]
    },
    "roles": [
      "role1",
      "role2",
      "roleN"
    ]
  },
  {
    "name": "name",
    "age": 18,
    "location": {
      "city": "city",
      "country": "country",
      "localeCodes": [
        10,
        20,
        30
      ]
    },
    "roles": [
      "role1",
      "role2",
      "roleN"
    ]
  },
  {
    "name": "name",
    "age": 18,
    "location": {
      "city": "city",
      "country": "country",
      "localeCodes": [
        10,
        20,
        30
      ]
    },
    "roles": [
      "role1",
      "role2",
      "roleN"
    ]
  }
]`)

            const arrayItemsSchema = schema.items as SchemaObject

            expect(arrayItemsSchema.type).toEqual("object")
            expect(arrayItemsSchema.example).toEqual(`{
  "name": "name",
  "age": 18,
  "location": {
    "city": "city",
    "country": "country",
    "localeCodes": [
      10,
      20,
      30
    ]
  },
  "roles": [
    "role1",
    "role2",
    "roleN"
  ]
}`)
            expect(arrayItemsSchema.properties).toEqual({
                "name": {
                    "type": "string",
                    "example": "name"
                },
                "age": {
                    "type": "number",
                    "example": 18
                },
                "location": {
                    "type": "object",
                    "example": "{\n  \"city\": \"city\",\n  \"country\": \"country\",\n  \"localeCodes\": [\n    10,\n    20,\n    30\n  ]\n}",
                    "properties": {
                        "city": {
                            "type": "string",
                            "example": "city"
                        },
                        "country": {
                            "type": "string",
                            "example": "country"
                        },
                        "localeCodes": {
                            "type": "array",
                            "example": "[\n  10,\n  20,\n  30\n]",
                            "items": {
                                "type": "number",
                                "example": 10
                            }
                        }
                    }
                },
                "roles": {
                    "type": "array",
                    "example": "[\n  \"role1\",\n  \"role2\",\n  \"roleN\"\n]",
                    "items": {
                        "type": "string",
                        "example": "role1"
                    }
                }
            })
        })
    })

    describe.each([
        ["json"],
        ["yml"]
    ])("when_openapi_enabled_then_openapi_spec_contains_empty_security_for_no_auth_endpoints(%s)", (specFormat) => {
        it("contains empty security for no auth endpoints", async () => {
            const endpoint = await getOpenApiEndpoint(test, specFormat, "/test/no-auth", "get")

            expect(endpoint.security).toBeDefined()
            expect(endpoint.security).toHaveLength(0)
        })
    })

    describe.each([
        ["json"],
        ["yml"]
    ])("when_openapi_enabled_and_basic_auth_filter_defined_then_openapi_spec_contains_security_scheme(%s)", (specFormat) => {
        it("contains security scheme", async () => {
            test["app"].middlewareRegistry.addAuthFilter(new TestAuthFilter("luke", "vaderismydad"))

            const response = await requestParsedOpenApiSpec(test, specFormat)

            const securitySchemes = Object.keys(response.value.components.securitySchemes)

            expect(securitySchemes).toContain("basic")
        })
    })

    describe.each([
        ["json"],
        ["yml"]
    ])("when_openapi_enabled_and_basic_auth_filter_defined_then_openapi_spec_contains_http_basic_security_scheme(%s)", (specFormat) => {
        it("contains http basic security scheme", async () => {
            test["app"].middlewareRegistry.addAuthFilter(new TestAuthFilter("luke", "vaderismydad"))

            const response = await requestParsedOpenApiSpec(test, specFormat)
            const spec = response.value

            const scheme = spec.components.securitySchemes["basic"] as SecuritySchemeObject

            expect(scheme.type).toEqual("http")
            expect(scheme.scheme).toEqual("basic")
        })
    })

    describe.each([
        ["json"],
        ["yml"]
    ])("when_openapi_enabled_and_custom_auth_filter_defined_then_openapi_spec_contains_security_scheme(%s)", (specFormat) => {
        it("contains security scheme", async () => {
            test["app"].middlewareRegistry.addAuthFilter(new TestCustomAuthFilter("luke"))

            const response = await requestParsedOpenApiSpec(test, specFormat)
            const securitySchemes = Object.keys(response.value.components.securitySchemes)

            expect(securitySchemes).toContain("bearerAuth")
        })
    })

    describe.each([
        ["json"],
        ["yml"]
    ])("when_openapi_enabled_and_custom_auth_filter_defined_then_openapi_spec_contains_custom_security_scheme(%s)", (specFormat) => {
        it("contains custom security scheme", async () => {
            test["app"].middlewareRegistry.addAuthFilter(new TestCustomAuthFilter("luke"))

            const response = await requestParsedOpenApiSpec(test, specFormat)
            const spec = response.value

            const scheme = spec.components.securitySchemes["bearerAuth"] as SecuritySchemeObject

            expect(scheme.type).toEqual("http")
            expect(scheme.scheme).toEqual("bearer")
            expect(scheme.bearerFormat).toEqual("JWT")
        })
    })

    describe.each([
        ["json"],
        ["yml"]
    ])("when_openapi_enabled_and_basic_auth_filter_and_custom_auth_filter_defined_then_openapi_spec_contains_both_security_scheme(%s)", (specFormat) => {
        it("contains both security schemes", async () => {
            test["app"].middlewareRegistry.addAuthFilter(new TestAuthFilter("luke", "vaderismydad"))
            test["app"].middlewareRegistry.addAuthFilter(new TestCustomAuthFilter("luke"))

            const response = await requestParsedOpenApiSpec(test, specFormat)

            const securitySchemes = Object.keys(response.value.components.securitySchemes)

            expect(securitySchemes).toContain("basic")
            expect(securitySchemes).toContain("bearerAuth")
        })
    })


    describe.each([
        ["json"],
        ["yml"]
    ])("when_openapi_enabled_with_auth_and_basic_auth_filter_defined_and_request_is_unauthorized_then_openapi_spec_request_returns_401_unauthroized(%s)", (specFileFormat) => {
        it("returns 401", async () => {
            test.setup({
                name: "Test API",
                version: "v1",
                openApi: {
                    enabled: true,
                    useAuthentication: true
                }
            })

            test["app"] = new ApiLambdaApp(TestBase.CONTROLLERS_PATH, test["appConfig"])

            test["app"].middlewareRegistry.addAuthFilter(new TestAuthFilter("luke", "vaderismydad"))

            const response = await requestOpenApiSpec(test, specFileFormat)

            expect(response.statusCode).toEqual(401)
        })
    })

    describe.each([
        ["json"],
        ["yml"]
    ])("when_openapi_enabled_with_auth_and_basic_auth_filter_defined_and_request_is_authorized_then_openapi_spec_request_returns_200_ok(%s)", (specFileFormat) => {
        it("returns 200", async () => {
            test.setup({
                name: "Test API",
                version: "v1",
                openApi: {
                    enabled: true,
                    useAuthentication: true
                }
            })

            test["app"] = new ApiLambdaApp(TestBase.CONTROLLERS_PATH, test["appConfig"])

            test["app"].middlewareRegistry.addAuthFilter(new TestAuthFilter("luke", "vaderismydad"))

            const response = await test.sendRequest(
                RequestBuilder.get(`/open-api.${specFileFormat}`)
                    .basicAuth("luke", "vaderismydad")
                    .build()
            )

            expect(response.statusCode).toEqual(200)
        })
    })
})
