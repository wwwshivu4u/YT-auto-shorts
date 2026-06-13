import os
import json
import base64
import hashlib

DB_FILE = os.path.join(os.path.dirname(os.path.abspath(__file__)), "projects_db.txt")

def get_hash(text: str) -> str:
    """Returns the SHA256 hash of a string."""
    return hashlib.sha256(text.encode("utf-8")).hexdigest()

def load_projects() -> dict:
    """Loads all projects from the hashed text database file."""
    projects = {}
    if not os.path.exists(DB_FILE):
        return projects

    with open(DB_FILE, "r", encoding="utf-8") as f:
        for line in f:
            line = line.strip()
            if not line or ":" not in line:
                continue
            
            parts = line.split(":", 1)
            hash_id = parts[0].strip()
            encoded_data = parts[1].strip()
            
            try:
                # Base64 decode and JSON deserialize
                json_bytes = base64.b64decode(encoded_data)
                project_data = json.loads(json_bytes.decode("utf-8"))
                project_name = project_data.get("name", "Unnamed Project")
                projects[project_name] = project_data
            except Exception as e:
                print(f"Error parsing database line: {e}")
                
    return projects

def save_project(name: str, data: dict) -> str:
    """Saves or updates a project in the database. Returns the hash id."""
    projects = load_projects()
    
    # Update local memory representation
    data["name"] = name
    projects[name] = data
    
    # Write all back to the text file
    with open(DB_FILE, "w", encoding="utf-8") as f:
        for p_name, p_data in projects.items():
            hash_id = get_hash(p_name)
            json_str = json.dumps(p_data)
            encoded_data = base64.b64encode(json_str.encode("utf-8")).decode("utf-8")
            f.write(f"{hash_id}:{encoded_data}\n")
            
    return get_hash(name)

def delete_project(name: str) -> bool:
    """Deletes a project from the database by name."""
    projects = load_projects()
    if name not in projects:
        return False
        
    del projects[name]
    
    with open(DB_FILE, "w", encoding="utf-8") as f:
        for p_name, p_data in projects.items():
            hash_id = get_hash(p_name)
            json_str = json.dumps(p_data)
            encoded_data = base64.b64encode(json_str.encode("utf-8")).decode("utf-8")
            f.write(f"{hash_id}:{encoded_data}\n")
            
    return True

# Simple test runner when executed directly
if __name__ == "__main__":
    test_project = {
        "name": "Gaming Stream Highlighs",
        "youtube_url": "https://www.youtube.com/watch?v=dQw4w9WgXcQ",
        "gemini_enabled": True,
        "clipping_style": "split_screen",
        "font_family": "Impact",
        "font_size": 24,
        "bg_music": "synthwave.mp3"
    }
    h_id = save_project(test_project["name"], test_project)
    print(f"Saved project with hash: {h_id}")
    
    loaded = load_projects()
    print("Loaded projects:", loaded.keys())
    assert test_project["name"] in loaded
    print("Test passed successfully!")
