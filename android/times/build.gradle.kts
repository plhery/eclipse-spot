plugins {
    alias(libs.plugins.kotlin.jvm)
    alias(libs.plugins.kotlin.serialization)
    // Java has things that Android 12 lacks: this finds them.
    alias(libs.plugins.animalsniffer)
}

kotlin { jvmToolchain(21) }

dependencies {
    api(libs.serialization.json)
    api(libs.coroutines.core)
    signature(variantOf(libs.gummy.bears.api31) { artifactType("signature") })
    testImplementation(libs.junit)
    testImplementation(libs.coroutines.test)
}

animalsniffer { sourceSets = listOf(project.sourceSets.main.get()) }

// The tests read the site's own files: nothing is copied.
val repo: File = rootDir.parentFile
tasks.test {
    inputs.files(
        fileTree(repo.resolve("tests")) { include("*.json") },
        repo.resolve("src/data/coming.json"),
        repo.resolve("ios/EclipseTimes/Tests/EclipseTimesTests/same.json"),
    ).withPropertyName("tables")
    systemProperty("repo", repo.path)
}
